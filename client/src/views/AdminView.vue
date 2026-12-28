<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  api, MEAL_OPTIONS, setToken, type FaqItem, type GalleryItem, type Rsvp,
  type RundownItem, type Settings, type StoryEntry, type WeddingTable, type Wish,
} from '../api';
import RoundTable from '../components/RoundTable.vue';

const router = useRouter();
const tab = ref<'guests' | 'tables' | 'content' | 'wishes' | 'settings'>('guests');
const rsvps = ref<Rsvp[]>([]);
const tables = ref<WeddingTable[]>([]);
const settings = ref<Settings | null>(null);
const search = ref('');
const error = ref('');
const notice = ref('');
const editing = ref<Rsvp | null>(null);
const newTable = reactive({ name: '', capacity: 10 });
const gallery = ref<GalleryItem[]>([]);
const rundown = ref<RundownItem[]>([]);
const story = ref<StoryEntry[]>([]);
const faqs = ref<FaqItem[]>([]);
const wishes = ref<Wish[]>([]);
const newGallery = reactive({ imageUrl: '', caption: '', sortOrder: 0 });
const newRundown = reactive({ timeLabel: '', title: '', description: '', sortOrder: 0 });
const newStory = reactive({ dateLabel: '', title: '', description: '', imageUrl: '', sortOrder: 0 });
const newFaq = reactive({ question: '', answer: '', sortOrder: 0 });

const attending = computed(() => rsvps.value.filter((r) => r.attending));
const totalGuests = computed(() => attending.value.reduce((s, r) => s + r.partySize, 0));
const unassigned = computed(() => attending.value.filter((r) => r.tableId === null));
const declined = computed(() => rsvps.value.filter((r) => !r.attending));

// --- Round-table seating (tap-to-move + drag-and-drop) ---
const selectedGuestId = ref<number | null>(null);
const busy = ref(false);
const selectedGuest = computed(
  () => attending.value.find((r) => r.id === selectedGuestId.value) ?? null,
);

function selectGuest(r: Rsvp) {
  selectedGuestId.value = selectedGuestId.value === r.id ? null : r.id;
  error.value = '';
  notice.value = selectedGuestId.value
    ? `${r.name} selected — tap an empty seat to move them, an occupied seat to swap, or Unassign.`
    : '';
}

/** Move a guest to a table/seat, or swap with the seat's occupant. */
async function seatGuest(guest: Rsvp, table: WeddingTable, seatNumber: number | null, occupant: Rsvp | null) {
  if (occupant && occupant.id !== guest.id) {
    await run(() => api.swap(guest.id, occupant.id), `${guest.name} swapped with ${occupant.name}.`);
  } else if (guest.tableId === table.id && guest.seatNumber === seatNumber) {
    notice.value = `${guest.name} is already seated there.`;
    return;
  } else {
    await run(
      () => api.assign(guest.id, table.id, seatNumber),
      `${guest.name} seated at ${table.name}${seatNumber ? `, seat ${seatNumber}` : ''}.`,
    );
  }
  if (!error.value) selectedGuestId.value = null;
}

function onSeatTap(table: WeddingTable, seatNumber: number, occupant: Rsvp | null) {
  if (busy.value) return;
  const guest = selectedGuest.value;
  if (!guest) {
    if (occupant) selectGuest(occupant);
    else notice.value = 'Select a guest first (tap their seat or name), then tap an empty seat.';
    return;
  }
  if (occupant?.id === guest.id) { selectGuest(guest); return; }
  void seatGuest(guest, table, seatNumber, occupant);
}

function onCentreTap(table: WeddingTable) {
  const guest = selectedGuest.value;
  if (!guest) {
    notice.value = `${table.name}: ${table.occupied}/${table.capacity} seats taken. Select a guest, then tap a seat.`;
    return;
  }
  void seatGuest(guest, table, null, null);
}

function onGuestDrop(guestId: number, table: WeddingTable, seatNumber: number | null, occupant: Rsvp | null) {
  const guest = attending.value.find((r) => r.id === guestId);
  if (guest && occupant?.id !== guest.id) void seatGuest(guest, table, seatNumber, occupant);
}

function onUnassignDrop(event: DragEvent) {
  event.preventDefault();
  const guestId = Number(event.dataTransfer?.getData('text/plain'));
  const guest = attending.value.find((r) => r.id === guestId);
  if (guest) void unassignGuest(guest);
}

async function unassignGuest(guest: Rsvp) {
  await run(() => api.assign(guest.id, null, null), `${guest.name} unassigned.`);
  if (!error.value) selectedGuestId.value = null;
}

function onChipDragStart(event: DragEvent, guest: Rsvp) {
  event.dataTransfer?.setData('text/plain', String(guest.id));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

async function load() {
  error.value = '';
  try {
    [rsvps.value, tables.value, settings.value, gallery.value, rundown.value,
      story.value, faqs.value, wishes.value] = await Promise.all([
      api.rsvps(search.value),
      api.tables(),
      api.settings(),
      api.gallery(),
      api.rundown(),
      api.story(),
      api.faqs(),
      api.wishes(),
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
  busy.value = true;
  try {
    await action();
    notice.value = okMessage;
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Something went wrong.';
  } finally {
    busy.value = false;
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

const addGallery = () => run(async () => {
  await api.createGallery({ ...newGallery });
  newGallery.imageUrl = ''; newGallery.caption = ''; newGallery.sortOrder = gallery.value.length;
}, 'Gallery photo added.');
const saveGallery = (i: GalleryItem) => run(() => api.updateGallery(i), 'Gallery photo saved.');
const removeGallery = (i: GalleryItem) =>
  confirm('Delete this gallery photo?') && run(() => api.deleteGallery(i.id), 'Gallery photo deleted.');

const addRundown = () => run(async () => {
  await api.createRundown({ ...newRundown });
  newRundown.timeLabel = ''; newRundown.title = ''; newRundown.description = '';
  newRundown.sortOrder = rundown.value.length;
}, 'Rundown item added.');
const saveRundown = (i: RundownItem) => run(() => api.updateRundown(i), 'Rundown item saved.');
const removeRundown = (i: RundownItem) =>
  confirm(`Delete rundown item "${i.title}"?`) && run(() => api.deleteRundown(i.id), 'Rundown item deleted.');

const addStory = () => run(async () => {
  await api.createStory({ ...newStory });
  newStory.dateLabel = ''; newStory.title = ''; newStory.description = ''; newStory.imageUrl = '';
  newStory.sortOrder = story.value.length;
}, 'Story entry added.');
const saveStory = (i: StoryEntry) => run(() => api.updateStory(i), 'Story entry saved.');
const removeStory = (i: StoryEntry) =>
  confirm(`Delete story entry "${i.title}"?`) && run(() => api.deleteStory(i.id), 'Story entry deleted.');

const addFaq = () => run(async () => {
  await api.createFaq({ ...newFaq });
  newFaq.question = ''; newFaq.answer = ''; newFaq.sortOrder = faqs.value.length;
}, 'FAQ added.');
const saveFaq = (i: FaqItem) => run(() => api.updateFaq(i), 'FAQ saved.');
const removeFaq = (i: FaqItem) =>
  confirm('Delete this FAQ?') && run(() => api.deleteFaq(i.id), 'FAQ deleted.');

const toggleWish = (w: Wish) =>
  run(() => api.setWishVisible(w.id, !w.visible), w.visible ? 'Wish hidden.' : 'Wish shown.');
const removeWish = (w: Wish) =>
  confirm(`Delete wish from ${w.name}?`) && run(() => api.deleteWish(w.id), 'Wish deleted.');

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
      <button :class="{ active: tab === 'content' }" @click="tab = 'content'">Gallery, rundown & more</button>
      <button :class="{ active: tab === 'wishes' }" @click="tab = 'wishes'">Wishes ({{ wishes.length }})</button>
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
        <label>Contact (optional) <input v-model="editing.contact" maxlength="160" /></label>
        <label class="inline">
          <input
            v-model="editing.attending"
            type="checkbox"
            @change="editing.attending && !editing.mealPreference && (editing.mealPreference = 'No preference')"
          /> Attending
        </label>
        <label v-if="editing.attending">Party size <input v-model.number="editing.partySize" type="number" min="1" max="20" /></label>
        <label v-if="editing.attending">
          Meal preference
          <select v-model="editing.mealPreference">
            <option v-if="editing.mealPreference && !MEAL_OPTIONS.includes(editing.mealPreference)" :value="editing.mealPreference">
              {{ editing.mealPreference }} (previous option)
            </option>
            <option v-for="meal in MEAL_OPTIONS" :key="meal">{{ meal }}</option>
          </select>
        </label>
        <label v-if="editing.attending">Notes <textarea v-model="editing.notes" rows="2" /></label>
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

      <div class="seating-bar card" :class="{ active: !!selectedGuest }">
        <template v-if="selectedGuest">
          <p>
            <strong>{{ selectedGuest.name }}</strong>
            (party of {{ selectedGuest.partySize }}) selected — tap an empty seat to move,
            an occupied seat to swap, or drag them onto a seat.
          </p>
          <div class="row">
            <button class="ghost" :disabled="busy" @click="unassignGuest(selectedGuest)">Unassign</button>
            <button class="ghost" :disabled="busy" @click="selectedGuestId = null">Cancel</button>
          </div>
        </template>
        <p v-else class="muted">
          Tap a guest's seat (or an unassigned name below) to select them, then tap where they
          should sit. Drag-and-drop works too. A party fills as many seats as its size.
        </p>
      </div>

      <div
        class="card unassigned-zone"
        @dragover.prevent
        @drop="onUnassignDrop"
      >
        <h2>Unassigned attending parties ({{ unassigned.length }})</h2>
        <p v-if="unassigned.length === 0" class="muted">Everyone attending has a table. Drag a seated guest here to unassign them.</p>
        <div v-else class="chip-row">
          <button
            v-for="r in unassigned"
            :key="r.id"
            type="button"
            class="guest-chip"
            :class="{ selected: selectedGuestId === r.id }"
            :disabled="busy"
            draggable="true"
            @click="selectGuest(r)"
            @dragstart="onChipDragStart($event, r)"
          >
            {{ r.name }} · party of {{ r.partySize }}
          </button>
        </div>
      </div>

      <div class="round-grid">
        <article v-for="t in tables" :key="t.id" class="card round-card">
          <RoundTable
            :table="t"
            :selected-id="selectedGuestId"
            :busy="busy"
            @seat-tap="onSeatTap"
            @centre-tap="onCentreTap"
            @guest-drop="onGuestDrop"
          />
          <ul v-if="t.guests.length" class="round-legend">
            <li v-for="g in t.guests" :key="g.id">
              <button
                type="button"
                class="legend-name"
                :class="{ selected: selectedGuestId === g.id }"
                :disabled="busy"
                @click="selectGuest(g)"
              >
                {{ g.name }}
              </button>
              <span class="muted">
                party of {{ g.partySize }}<span v-if="g.seatNumber"> · from seat {{ g.seatNumber }}</span>
              </span>
            </li>
          </ul>
          <p v-else class="muted">No guests yet.</p>
          <details class="table-edit">
            <summary>Edit table</summary>
            <div class="row">
              <input v-model="t.name" aria-label="Table name" />
              <input v-model.number="t.capacity" type="number" min="1" max="100" aria-label="Capacity" class="seat" />
            </div>
            <div class="row">
              <button :disabled="busy" @click="saveTable(t)">Save</button>
              <button class="ghost danger" :disabled="busy" @click="removeTable(t)">Delete</button>
            </div>
          </details>
        </article>
      </div>
    </section>


    <section v-else-if="tab === 'content'">
      <div class="card">
        <h2>Gallery</h2>
        <p class="muted">Paste image URLs (hosted photos). Until you add some, the landing shows the dummy couple illustration.</p>
        <form @submit.prevent="addGallery">
          <label>Image URL <input v-model="newGallery.imageUrl" required placeholder="https://…" /></label>
          <label>Caption <input v-model="newGallery.caption" /></label>
          <label>Order <input v-model.number="newGallery.sortOrder" type="number" class="seat" /></label>
          <button type="submit">Add photo</button>
        </form>
        <div v-for="item in gallery" :key="item.id" class="content-item">
          <img :src="item.imageUrl" :alt="item.caption" class="thumb" />
          <label>Image URL <input v-model="item.imageUrl" /></label>
          <label>Caption <input v-model="item.caption" /></label>
          <label>Order <input v-model.number="item.sortOrder" type="number" class="seat" /></label>
          <div class="row">
            <button @click="saveGallery(item)">Save</button>
            <button class="ghost danger" @click="removeGallery(item)">Delete</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Rundown</h2>
        <form @submit.prevent="addRundown">
          <label>Time <input v-model="newRundown.timeLabel" placeholder="17:00" /></label>
          <label>Title <input v-model="newRundown.title" required placeholder="Ceremony" /></label>
          <label>Description <textarea v-model="newRundown.description" rows="2" /></label>
          <label>Order <input v-model.number="newRundown.sortOrder" type="number" class="seat" /></label>
          <button type="submit">Add rundown item</button>
        </form>
        <div v-for="item in rundown" :key="item.id" class="content-item">
          <label>Time <input v-model="item.timeLabel" /></label>
          <label>Title <input v-model="item.title" /></label>
          <label>Description <textarea v-model="item.description" rows="2" /></label>
          <label>Order <input v-model.number="item.sortOrder" type="number" class="seat" /></label>
          <div class="row">
            <button @click="saveRundown(item)">Save</button>
            <button class="ghost danger" @click="removeRundown(item)">Delete</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Love story</h2>
        <form @submit.prevent="addStory">
          <label>Date label <input v-model="newStory.dateLabel" placeholder="June 2022" /></label>
          <label>Title <input v-model="newStory.title" required placeholder="How we met" /></label>
          <label>Description <textarea v-model="newStory.description" rows="3" /></label>
          <label>Image URL (optional) <input v-model="newStory.imageUrl" placeholder="https://…" /></label>
          <label>Order <input v-model.number="newStory.sortOrder" type="number" class="seat" /></label>
          <button type="submit">Add story entry</button>
        </form>
        <div v-for="item in story" :key="item.id" class="content-item">
          <label>Date label <input v-model="item.dateLabel" /></label>
          <label>Title <input v-model="item.title" /></label>
          <label>Description <textarea v-model="item.description" rows="3" /></label>
          <label>Image URL <input v-model="item.imageUrl" /></label>
          <label>Order <input v-model.number="item.sortOrder" type="number" class="seat" /></label>
          <div class="row">
            <button @click="saveStory(item)">Save</button>
            <button class="ghost danger" @click="removeStory(item)">Delete</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>FAQ</h2>
        <form @submit.prevent="addFaq">
          <label>Question <input v-model="newFaq.question" required placeholder="Can I bring a plus-one?" /></label>
          <label>Answer <textarea v-model="newFaq.answer" rows="2" /></label>
          <label>Order <input v-model.number="newFaq.sortOrder" type="number" class="seat" /></label>
          <button type="submit">Add FAQ</button>
        </form>
        <div v-for="item in faqs" :key="item.id" class="content-item">
          <label>Question <input v-model="item.question" /></label>
          <label>Answer <textarea v-model="item.answer" rows="2" /></label>
          <label>Order <input v-model.number="item.sortOrder" type="number" class="seat" /></label>
          <div class="row">
            <button @click="saveFaq(item)">Save</button>
            <button class="ghost danger" @click="removeFaq(item)">Delete</button>
          </div>
        </div>
      </div>
    </section>

    <section v-else-if="tab === 'wishes'">
      <div class="table-wrap">
        <table>
          <thead><tr><th>From</th><th>Message</th><th>Visible</th><th></th></tr></thead>
          <tbody>
            <tr v-for="w in wishes" :key="w.id" :class="{ 'hidden-wish': !w.visible }">
              <td>{{ w.name }}<small>{{ new Date(w.createdAt).toLocaleString() }}</small></td>
              <td>{{ w.message }}</td>
              <td>{{ w.visible ? 'Yes' : 'Hidden' }}</td>
              <td class="actions">
                <button class="ghost" @click="toggleWish(w)">{{ w.visible ? 'Hide' : 'Show' }}</button>
                <button class="ghost danger" @click="removeWish(w)">Delete</button>
              </td>
            </tr>
            <tr v-if="wishes.length === 0"><td colspan="4">No wishes yet.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="settings" class="card narrow">
      <h2>Landing page settings</h2>
      <form @submit.prevent="saveSettings">
        <label>Couple names <input v-model="settings.coupleNames" /></label>
        <label>Wedding date <input v-model="settings.weddingDate" placeholder="Saturday, 12 June 2027" /></label>
        <label>Countdown to (same day as wedding date; time optional) <input v-model="settings.countdownAt" type="datetime-local" /></label>
        <label>Hero image URL <input v-model="settings.heroImageUrl" placeholder="https://…" /></label>
        <label>Venue <input v-model="settings.venue" placeholder="Venue name, city" /></label>
        <label>Venue address <input v-model="settings.venueAddress" placeholder="Street, district, city" /></label>
        <label>Maps link <input v-model="settings.mapsUrl" placeholder="https://maps.google.com/…" /></label>
        <label>Dress code <input v-model="settings.dressCode" placeholder="Pastel formal — please avoid white" /></label>
        <label>Gift / angpao info <textarea v-model="settings.giftInfo" rows="4" placeholder="Your presence is the greatest gift. If you wish to give an angpao, …" /></label>
        <label>RSVP deadline <input v-model="settings.rsvpDeadline" placeholder="1 May 2027" /></label>
        <label>Message <textarea v-model="settings.message" rows="3" /></label>
        <button type="submit">Save settings</button>
      </form>
    </section>
  </main>
</template>
