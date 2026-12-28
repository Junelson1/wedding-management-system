<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, MEAL_OPTIONS, setToken, type Rsvp, type Settings, type WeddingTable } from '../api';

const router = useRouter();
const tab = ref<'guests' | 'tables' | 'settings'>('guests');
const rsvps = ref<Rsvp[]>([]);
const tables = ref<WeddingTable[]>([]);
const settings = ref<Settings | null>(null);
const search = ref('');
const error = ref('');
const notice = ref('');
const editing = ref<Rsvp | null>(null);
const newTable = reactive({ name: '', capacity: 10 });

const attending = computed(() => rsvps.value.filter((r) => r.attending));
const totalGuests = computed(() => attending.value.reduce((s, r) => s + r.partySize, 0));
const unassigned = computed(() => attending.value.filter((r) => r.tableId === null));
const declined = computed(() => rsvps.value.filter((r) => !r.attending));

async function load() {
  error.value = '';
  try {
    [rsvps.value, tables.value, settings.value] = await Promise.all([
      api.rsvps(search.value),
      api.tables(),
      api.settings(),
    ]);
  } catch (e) {
    if (e instanceof Error && e.message.includes('login')) {
      setToken(null);
      await router.push('/admin/login');
    } else {
      error.value = e instanceof Error ? e.message : 'Failed to load.';
    }
  }
}

onMounted(load);

function tableName(id: number | null) {
  return tables.value.find((t) => t.id === id)?.name ?? '—';
}

async function run(action: () => Promise<unknown>, okMessage: string) {
  error.value = '';
  notice.value = '';
  try {
    await action();
    notice.value = okMessage;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Something went wrong.';
  }
}

const saveEdit = () =>
  editing.value &&
  run(async () => {
    await api.updateRsvp(editing.value!.id, editing.value);
    editing.value = null;
  }, 'Guest updated.');

const removeGuest = (r: Rsvp) =>
  confirm(`Delete RSVP from ${r.name}?`) && run(() => api.deleteRsvp(r.id), 'Guest deleted.');

function assign(r: Rsvp, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  const tableId = value === '' ? null : Number(value);
  run(() => api.assign(r.id, tableId, tableId === null ? null : r.seatNumber), 'Seat assignment saved.');
}

function assignSeat(r: Rsvp, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  const seat = value === '' ? null : Number(value);
  if (r.tableId === null) return;
  run(() => api.assign(r.id, r.tableId, seat), 'Seat number saved.');
}

const addTable = () =>
  run(async () => {
    await api.createTable(newTable.name, newTable.capacity);
    newTable.name = '';
    newTable.capacity = 10;
  }, 'Table added.');

const saveTable = (t: WeddingTable) => run(() => api.updateTable(t.id, t.name, t.capacity), 'Table updated.');
const removeTable = (t: WeddingTable) =>
  confirm(`Delete ${t.name}? Its guests become unassigned.`) &&
  run(() => api.deleteTable(t.id), 'Table deleted.');

const saveSettings = () =>
  settings.value && run(() => api.saveSettings(settings.value!), 'Settings saved.');

function logout() {
  setToken(null);
  router.push('/');
}
</script>

<template>
  <main class="admin">
    <header class="admin-head">
      <h1>Wedding admin</h1>
      <div>
        <button class="ghost" @click="api.exportCsv()">Export CSV</button>
        <button class="ghost" @click="logout">Log out</button>
      </div>
    </header>

    <section class="stats">
      <div><strong>{{ rsvps.length }}</strong><span>RSVPs</span></div>
      <div><strong>{{ totalGuests }}</strong><span>attending guests</span></div>
      <div><strong>{{ unassigned.length }}</strong><span>parties unassigned</span></div>
      <div><strong>{{ declined.length }}</strong><span>declined</span></div>
    </section>

    <nav class="tabs">
      <button :class="{ active: tab === 'guests' }" @click="tab = 'guests'">Guests & seats</button>
      <button :class="{ active: tab === 'tables' }" @click="tab = 'tables'">Tables</button>
      <button :class="{ active: tab === 'settings' }" @click="tab = 'settings'">Settings</button>
    </nav>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notice" class="notice">{{ notice }}</p>

    <section v-if="tab === 'guests'">
      <input v-model="search" class="search" placeholder="Search name or contact…" @input="load" />
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Guest</th><th>Contact</th><th>Attending</th><th>Party</th>
              <th>Meal</th><th>Table</th><th>Seat</th><th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rsvps" :key="r.id" :class="{ declined: !r.attending }">
              <td>{{ r.name }}<small v-if="r.notes">{{ r.notes }}</small></td>
              <td>{{ r.contact }}</td>
              <td>{{ r.attending ? 'Yes' : 'No' }}</td>
              <td>{{ r.attending ? r.partySize : '—' }}</td>
              <td>{{ r.attending ? r.mealPreference : '—' }}</td>
              <td>
                <select v-if="r.attending" :value="r.tableId ?? ''" @change="assign(r, $event)">
                  <option value="">Unassigned</option>
                  <option v-for="t in tables" :key="t.id" :value="t.id">
                    {{ t.name }} ({{ t.occupied }}/{{ t.capacity }})
                  </option>
                </select>
                <span v-else>—</span>
              </td>
              <td>
                <input
                  v-if="r.attending && r.tableId !== null"
                  class="seat"
                  type="number"
                  min="1"
                  :value="r.seatNumber ?? ''"
                  @change="assignSeat(r, $event)"
                />
                <span v-else>—</span>
              </td>
              <td class="actions">
                <button class="ghost" @click="editing = { ...r }">Edit</button>
                <button class="ghost danger" @click="removeGuest(r)">Delete</button>
              </td>
            </tr>
            <tr v-if="rsvps.length === 0"><td colspan="8">No RSVPs yet.</td></tr>
          </tbody>
        </table>
      </div>

      <form v-if="editing" class="card" @submit.prevent="saveEdit">
        <h2>Edit {{ editing.name }}</h2>
        <label>Name <input v-model="editing.name" required /></label>
        <label>Contact <input v-model="editing.contact" required /></label>
        <label class="inline">
          <input v-model="editing.attending" type="checkbox" /> Attending
        </label>
        <label>Party size <input v-model.number="editing.partySize" type="number" min="1" max="20" /></label>
        <label>
          Meal preference
          <select v-model="editing.mealPreference">
            <option v-for="meal in MEAL_OPTIONS" :key="meal">{{ meal }}</option>
          </select>
        </label>
        <label>Notes <textarea v-model="editing.notes" rows="2" /></label>
        <div class="row">
          <button type="submit">Save</button>
          <button type="button" class="ghost" @click="editing = null">Cancel</button>
        </div>
      </form>
    </section>

    <section v-else-if="tab === 'tables'">
      <form class="row card" @submit.prevent="addTable">
        <label>Table name <input v-model="newTable.name" required placeholder="Table 6" /></label>
        <label>Capacity <input v-model.number="newTable.capacity" type="number" min="1" max="100" required /></label>
        <button type="submit">Add table</button>
      </form>

      <div v-if="unassigned.length" class="card">
        <h2>Unassigned attending parties ({{ unassigned.length }})</h2>
        <ul>
          <li v-for="r in unassigned" :key="r.id">{{ r.name }} — party of {{ r.partySize }}</li>
        </ul>
      </div>

      <div class="table-grid">
        <article v-for="t in tables" :key="t.id" class="card">
          <div class="row">
            <input v-model="t.name" aria-label="Table name" />
            <input v-model.number="t.capacity" type="number" min="1" max="100" aria-label="Capacity" class="seat" />
          </div>
          <p>{{ t.occupied }} / {{ t.capacity }} seats taken</p>
          <div class="bar"><div :style="{ width: `${Math.min(100, (t.occupied / t.capacity) * 100)}%` }" /></div>
          <ul v-if="t.guests.length">
            <li v-for="g in t.guests" :key="g.id">
              {{ g.name }} ({{ g.partySize }})<span v-if="g.seatNumber"> · seat {{ g.seatNumber }}</span>
            </li>
          </ul>
          <p v-else class="muted">No guests yet. Current table: {{ tableName(t.id) }}</p>
          <div class="row">
            <button @click="saveTable(t)">Save</button>
            <button class="ghost danger" @click="removeTable(t)">Delete</button>
          </div>
        </article>
      </div>
    </section>

    <section v-else-if="settings" class="card narrow">
      <h2>Landing page settings</h2>
      <form @submit.prevent="saveSettings">
        <label>Couple names <input v-model="settings.coupleNames" /></label>
        <label>Wedding date <input v-model="settings.weddingDate" placeholder="Saturday, 12 June 2027" /></label>
        <label>Venue <input v-model="settings.venue" placeholder="Venue name, city" /></label>
        <label>RSVP deadline <input v-model="settings.rsvpDeadline" placeholder="1 May 2027" /></label>
        <label>Message <textarea v-model="settings.message" rows="3" /></label>
        <button type="submit">Save settings</button>
      </form>
    </section>
  </main>
</template>
</atem:invoke>
</atem:function_calls>