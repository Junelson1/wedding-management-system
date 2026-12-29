<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  api, MEAL_OPTIONS, setToken, type FaqItem, type GalleryItem, type Invite, type Rsvp,
  type RundownItem, type Settings, type StoryEntry, type WeddingTable, type Wish,
} from '../api';
import RoundTable from '../components/RoundTable.vue';

const router = useRouter();
const tab = ref<'guests' | 'invites' | 'tables' | 'checkin' | 'content' | 'wishes' | 'settings'>('guests');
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
const invites = ref<Invite[]>([]);
const newInvite = reactive({ name: '', contact: '', partySize: 1 });
const importText = ref('');
const checkinSearch = ref('');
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
      story.value, faqs.value, wishes.value, invites.value] = await Promise.all([
      api.rsvps(search.value),
      api.tables(),
      api.settings(),
      api.gallery(),
      api.rundown(),
      api.story(),
      api.faqs(),
      api.wishes(),
      api.invites(),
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

// --- Invites, WhatsApp sharing, reminders ---
const notReplied = computed(() => invites.value.filter((i) => i.respondedAttending === null));
// Signed token link: no name/party in the URL, so guests cannot edit
// it into someone else's invitation or a bigger party.
const inviteLink = (i: Invite) =>
  `${window.location.origin}/?invite=${encodeURIComponent(i.inviteToken)}`;
function inviteMessage(i: Invite, reminder = false) {
  const s = settings.value;
  const lines = reminder
    ? [
        `Hello ${i.name}, a gentle reminder to reply to our wedding invitation.`,
        `Halo ${i.name}, pengingat ramah untuk mengonfirmasi kehadiran di pernikahan kami.`,
      ]
    : [
        `Hello ${i.name}, you are warmly invited to the wedding of ${s?.coupleNames ?? ''}${s?.weddingDate ? ` on ${s.weddingDate}` : ''}${s?.venue ? ` at ${s.venue}` : ''}.`,
        `Halo ${i.name}, dengan senang hati kami mengundang Anda ke pernikahan ${s?.coupleNames ?? ''}${s?.weddingDate ? ` pada ${s.weddingDate}` : ''}${s?.venue ? ` di ${s.venue}` : ''}.`,
      ];
  if (s?.rsvpDeadline) lines.push(`Kindly reply by ${s.rsvpDeadline} / Mohon konfirmasi sebelum ${s.rsvpDeadline}.`);
  lines.push(inviteLink(i));
  return lines.join('\n');
}
async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    notice.value = `${label} copied — paste it into WhatsApp.`;
    error.value = '';
  } catch {
    error.value = 'Copy failed — select and copy manually.';
  }
}
const waLink = (i: Invite, reminder = false) => {
  const digits = i.contact.replace(/[^\d]/g, '');
  return digits.length >= 8
    ? `https://wa.me/${digits}?text=${encodeURIComponent(inviteMessage(i, reminder))}`
    : '';
};
const addInvite = () => run(async () => {
  await api.createInvite({ ...newInvite });
  newInvite.name = ''; newInvite.contact = ''; newInvite.partySize = 1;
}, 'Invite added.');
const saveInvite = (i: Invite) => run(() => api.updateInvite(i), 'Invite saved.');
const removeInvite = (i: Invite) =>
  confirm(`Delete invitation for ${i.name}?`) && run(() => api.deleteInvite(i.id), 'Invite deleted.');
// Invite links are single-use; deleting the recorded RSVP re-enables
// the same link so the guest can reply again.
const resetInviteReply = (i: Invite) =>
  i.rsvpId !== null &&
  confirm(`Reset reply from ${i.name}? Their invite link can be used again.`) &&
  run(() => api.deleteRsvp(i.rsvpId!), 'Reply reset — invite link can be used again.');

// CSV import: Name,Contact,Party size (header optional, quotes supported).
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = []; let cell = ''; let quoted = false;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (quoted) {
      if (c === '"' && text[k + 1] === '"') { cell += '"'; k++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[k + 1] === '\n') k++;
      row.push(cell); cell = '';
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
async function importInvitesFrom(text: string) {
  const rows = parseCsv(text)
    .filter((r) => r[0]?.trim() && !/^name$/i.test(r[0].trim()))
    .map((r) => ({
      name: r[0].trim().slice(0, 120),
      contact: (r[1] ?? '').trim().slice(0, 160),
      partySize: Math.min(3, Math.max(1, Number(r[2]) || 1)),
    }));
  if (!rows.length) { error.value = 'No invite rows found. Use: Name,Contact,Party size'; return; }
  await run(() => api.importInvites(rows), `Imported ${rows.length} invite(s).`);
  if (!error.value) importText.value = '';
}
async function onImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) await importInvitesFrom(await file.text());
}

// --- Meal / allergy summary for the caterer ---
const mealSummary = computed(() =>
  MEAL_OPTIONS.map((meal) => {
    const parties = attending.value.filter((r) => r.mealPreference === meal);
    return { meal, parties: parties.length, guests: parties.reduce((sum, r) => sum + r.partySize, 0) };
  }),
);
const notedGuests = computed(() => attending.value.filter((r) => r.notes.trim()));

// --- Check-in ---
const checkinList = computed(() => {
  const q = checkinSearch.value.trim().toLowerCase();
  return attending.value.filter((r) => !q || `${r.name} ${r.contact}`.toLowerCase().includes(q));
});
const arrivedCount = computed(() => attending.value.filter((r) => r.checkedInAt).length);
const toggleCheckin = (r: Rsvp) =>
  run(() => api.checkin(r.id, !r.checkedInAt),
    r.checkedInAt ? `${r.name} marked not arrived.` : `${r.name} checked in — ${tableName(r.tableId)}.`);

const printChart = () => window.print();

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
        <button class="ghost" @click="printChart">Print seating chart</button>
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
      <button :class="{ active: tab === 'invites' }" @click="tab = 'invites'">Invites ({{ notReplied.length }} waiting)</button>
      <button :class="{ active: tab === 'tables' }" @click="tab = 'tables'">Tables</button>
      <button :class="{ active: tab === 'checkin' }" @click="tab = 'checkin'">Check-in ({{ arrivedCount }}/{{ attending.length }})</button>
      <button :class="{ active: tab === 'content' }" @click="tab = 'content'">Gallery, rundown & more</button>
      <button :class="{ active: tab === 'wishes' }" @click="tab = 'wishes'">Wishes ({{ wishes.length }})</button>
      <button :class="{ active: tab === 'settings' }" @click="tab = 'settings'">Settings</button>
    </nav>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notice" class="notice">{{ notice }}</p>

    <section v-if="tab === 'guests'">
      <div class="summary-grid">
        <div class="card">
          <h2>Meal summary</h2>
          <ul>
            <li v-for="m in mealSummary" :key="m.meal">
              {{ m.meal }}: <strong>{{ m.guests }}</strong> guest(s) in {{ m.parties }} party(ies)
            </li>
          </ul>
          <p class="muted">Counts every seat in each party; tell the caterer the guest numbers.</p>
        </div>
        <div class="card">
          <h2>Allergies & notes ({{ notedGuests.length }})</h2>
          <ul v-if="notedGuests.length">
            <li v-for="r in notedGuests" :key="r.id"><strong>{{ r.name }}</strong> — {{ r.notes }}</li>
          </ul>
          <p v-else class="muted">No notes yet.</p>
        </div>
      </div>
      <input v-model="search" class="search" placeholder="Search name or contact…" @input="load" />
      <div class="table-wrap">
        <table class="guests-table">
          <thead>
            <tr>
              <th>Guest</th><th>Contact</th><th>Attending</th><th>Party</th>
              <th>Meal</th><th>Table</th><th>Seat</th><th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rsvps" :key="r.id" :class="{ declined: !r.attending }">
              <td>{{ r.name }}<small v-if="r.notes">{{ r.notes }}</small></td>
              <td>{{ r.contact || '—' }}</td>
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
        <label v-if="editing.attending">Party size (max 3) <input v-model.number="editing.partySize" type="number" min="1" max="3" /></label>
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

    <section v-else-if="tab === 'invites'">
      <form class="row card" @submit.prevent="addInvite">
        <label>Guest name <input v-model="newInvite.name" required placeholder="Aunt May" /></label>
        <label>WhatsApp / contact <input v-model="newInvite.contact" placeholder="+62…" /></label>
        <label>Party size (max 3) <input v-model.number="newInvite.partySize" type="number" min="1" max="3" required /></label>
        <button type="submit">Add invite</button>
      </form>

      <div class="card">
        <h2>Import guests (CSV)</h2>
        <p class="muted">One guest per line: <code>Name,Contact,Party size</code> — header row optional. Export from Excel/Sheets as CSV, or paste below.</p>
        <label>CSV file <input type="file" accept=".csv,text/csv" @change="onImportFile" /></label>
        <label>Or paste CSV <textarea v-model="importText" rows="4" placeholder="Aunt May,+628123456,2&#10;Uncle Ben,,1" /></label>
        <button :disabled="!importText.trim()" @click="importInvitesFrom(importText)">Import pasted CSV</button>
      </div>

      <div class="card">
        <h2>Not replied yet ({{ notReplied.length }})</h2>
        <p v-if="notReplied.length === 0" class="muted">Everyone invited has replied.</p>
        <div v-for="i in notReplied" :key="i.id" class="row">
          <strong>{{ i.name }}</strong><span class="muted">party of {{ i.partySize }}</span>
          <button class="ghost" @click="copyText(inviteMessage(i, true), 'Reminder')">Copy reminder</button>
          <a v-if="waLink(i, true)" class="ghost" :href="waLink(i, true)" target="_blank" rel="noopener">WhatsApp reminder</a>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Guest</th><th>Contact</th><th>Party</th><th>Status</th><th>Share</th><th></th></tr></thead>
          <tbody>
            <tr v-for="i in invites" :key="i.id">
              <td><input v-model="i.name" aria-label="Guest name" /></td>
              <td><input v-model="i.contact" aria-label="Contact" /></td>
              <td><input v-model.number="i.partySize" type="number" min="1" max="3" class="seat" aria-label="Party size" /></td>
              <td>
                <span v-if="i.respondedAttending === null" class="invite-status waiting">Waiting</span>
                <span v-else-if="i.respondedAttending" class="invite-status yes">Attending</span>
                <span v-else class="invite-status no">Declined</span>
              </td>
              <td class="actions">
                <button class="ghost" @click="copyText(inviteLink(i), 'Invite link')">Copy link</button>
                <button class="ghost" @click="copyText(inviteMessage(i), 'WhatsApp message')">Copy WhatsApp text</button>
                <a v-if="waLink(i)" class="ghost" :href="waLink(i)" target="_blank" rel="noopener">Send via WhatsApp</a>
              </td>
              <td class="actions">
                <button class="ghost" @click="saveInvite(i)">Save</button>
                <button v-if="i.rsvpId !== null" class="ghost" @click="resetInviteReply(i)">Reset reply</button>
                <button class="ghost danger" @click="removeInvite(i)">Delete</button>
              </td>
            </tr>
            <tr v-if="invites.length === 0"><td colspan="6">No invites yet — add or import your guest list.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="tab === 'checkin'">
      <div class="card">
        <h2>Check-in — {{ arrivedCount }} of {{ attending.length }} parties arrived</h2>
        <input v-model="checkinSearch" class="search" placeholder="Search guest name…" />
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Guest</th><th>Party</th><th>Table</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-for="r in checkinList" :key="r.id" class="checkin-row">
              <td>{{ r.name }}<small v-if="r.notes">{{ r.notes }}</small></td>
              <td>{{ r.partySize }}</td>
              <td>{{ tableName(r.tableId) }}<span v-if="r.seatNumber"> · seat {{ r.seatNumber }}</span></td>
              <td><span v-if="r.checkedInAt" class="arrived">Arrived</span><span v-else class="muted">Not yet</span></td>
              <td class="actions">
                <button :class="{ ghost: !!r.checkedInAt }" :disabled="busy" @click="toggleCheckin(r)">
                  {{ r.checkedInAt ? 'Undo' : 'Mark arrived' }}
                </button>
              </td>
            </tr>
            <tr v-if="checkinList.length === 0"><td colspan="5">No attending guests match.</td></tr>
          </tbody>
        </table>
      </div>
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
        <label>Parking info <textarea v-model="settings.parkingInfo" rows="2" placeholder="Basement parking at the venue, free for guests…" /></label>
        <label>Dress code <input v-model="settings.dressCode" placeholder="Pastel formal — please avoid white" /></label>
        <label>Gift / angpao info <textarea v-model="settings.giftInfo" rows="4" placeholder="Your presence is the greatest gift. If you wish to give an angpao, …" /></label>
        <label>RSVP deadline <input v-model="settings.rsvpDeadline" placeholder="1 May 2027" /></label>
        <label>Message <textarea v-model="settings.message" rows="3" /></label>
        <button type="submit">Save settings</button>
      </form>
    </section>

    <section class="print-chart" aria-hidden="true">
      <h1>{{ settings?.coupleNames }} — seating chart</h1>
      <p>{{ settings?.weddingDate }}<span v-if="settings?.venue"> · {{ settings.venue }}</span></p>
      <div class="print-tables">
        <article v-for="t in tables" :key="t.id">
          <h2>{{ t.name }} ({{ t.occupied }}/{{ t.capacity }})</h2>
          <ul v-if="t.guests.length">
            <li v-for="g in t.guests" :key="g.id">
              {{ g.name }} — party of {{ g.partySize }}<span v-if="g.seatNumber">, seat {{ g.seatNumber }}</span>
            </li>
          </ul>
          <p v-else>—</p>
        </article>
      </div>
      <article v-if="unassigned.length" style="margin-top:1.2rem">
        <h2>Unassigned</h2>
        <ul><li v-for="g in unassigned" :key="g.id">{{ g.name }} — party of {{ g.partySize }}</li></ul>
      </article>
    </section>
  </main>
</template>
