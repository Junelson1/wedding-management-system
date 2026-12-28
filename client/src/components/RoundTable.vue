<script setup lang="ts">
import { computed } from 'vue';
import type { Rsvp, WeddingTable } from '../api';

const props = defineProps<{
  table: WeddingTable;
  /** Currently selected guest id (tap-to-move), or null. */
  selectedId: number | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  /** A seat was tapped. guest is null for an empty seat. */
  (e: 'seat-tap', table: WeddingTable, seatNumber: number, guest: Rsvp | null): void;
  /** The table centre was tapped (assign to table without a seat). */
  (e: 'centre-tap', table: WeddingTable): void;
  /** A guest was drag-dropped onto a seat (guest = occupant, for swap) or centre. */
  (e: 'guest-drop', guestId: number, table: WeddingTable, seatNumber: number | null, occupant: Rsvp | null): void;
}>();

interface Slot {
  seatNumber: number;
  guest: Rsvp | null;
  /** True for the seat the party's seatNumber anchors to. */
  anchor: boolean;
  /** 0-based position within the party (party of 3 fills 3 seats). */
  partyIndex: number;
}

/**
 * A party occupies partySize seats. Anchored parties start at their
 * seatNumber and fill consecutive seats (wrapping around the table);
 * unanchored parties fill the first free seats. Display only — the
 * stored model stays tableId + optional seatNumber per party.
 */
const slots = computed<Slot[]>(() => {
  const cap = props.table.capacity;
  const result: Slot[] = Array.from({ length: cap }, (_, i) => ({
    seatNumber: i + 1, guest: null, anchor: false, partyIndex: 0,
  }));
  const guests = [...props.table.guests].sort(
    (a, b) => (a.seatNumber ?? 999) - (b.seatNumber ?? 999) || a.id - b.id,
  );
  const place = (guest: Rsvp, startSeat: number) => {
    for (let i = 0; i < guest.partySize; i++) {
      let idx = (startSeat - 1 + i) % cap;
      let guard = 0;
      while (result[idx].guest && guard++ < cap) idx = (idx + 1) % cap;
      if (result[idx].guest) return; // table visually full (over capacity data)
      result[idx] = { seatNumber: idx + 1, guest, anchor: i === 0, partyIndex: i };
    }
  };
  for (const g of guests.filter((g) => g.seatNumber !== null)) place(g, g.seatNumber!);
  for (const g of guests.filter((g) => g.seatNumber === null)) {
    const firstFree = result.findIndex((s) => !s.guest);
    if (firstFree >= 0) place(g, firstFree + 1);
  }
  return result;
});

const seatSize = computed(() => {
  const cap = props.table.capacity;
  if (cap <= 8) return 62;
  if (cap <= 10) return 56;
  if (cap <= 12) return 50;
  if (cap <= 16) return 44;
  return 38;
});

function seatStyle(slot: Slot) {
  const angle = ((slot.seatNumber - 1) / props.table.capacity) * Math.PI * 2 - Math.PI / 2;
  const radius = 41; // % of the round-table stage
  return {
    left: `${50 + radius * Math.cos(angle)}%`,
    top: `${50 + radius * Math.sin(angle)}%`,
    width: `${seatSize.value}px`,
    height: `${seatSize.value}px`,
  };
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
}

function seatLabel(slot: Slot) {
  if (!slot.guest) return `Seat ${slot.seatNumber} at ${props.table.name}, empty`;
  const party = slot.guest.partySize > 1 ? `, party of ${slot.guest.partySize}` : '';
  return `Seat ${slot.seatNumber} at ${props.table.name}: ${slot.guest.name}${party}`;
}

function onDragStart(event: DragEvent, guest: Rsvp) {
  event.dataTransfer?.setData('text/plain', String(guest.id));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onDrop(event: DragEvent, seatNumber: number | null, occupant: Rsvp | null) {
  event.preventDefault();
  const guestId = Number(event.dataTransfer?.getData('text/plain'));
  if (guestId) emit('guest-drop', guestId, props.table, seatNumber, occupant);
}
</script>

<template>
  <div class="round-stage" :class="{ 'has-selection': selectedId !== null }">
    <button
      type="button"
      class="round-centre"
      :disabled="busy"
      :aria-label="`${table.name}, ${table.occupied} of ${table.capacity} seats taken. Tap to seat the selected guest here.`"
      @click="emit('centre-tap', table)"
      @dragover.prevent
      @drop="onDrop($event, null, null)"
    >
      <span class="round-centre-name">{{ table.name }}</span>
      <span class="round-centre-occ">{{ table.occupied }} / {{ table.capacity }}</span>
      <span class="round-centre-sub">{{ table.capacity - table.occupied }} free</span>
    </button>

    <button
      v-for="slot in slots"
      :key="slot.seatNumber"
      type="button"
      class="round-seat"
      :class="{
        occupied: !!slot.guest,
        empty: !slot.guest,
        anchor: slot.anchor,
        selected: slot.guest?.id === selectedId,
        'party-extra': !!slot.guest && !slot.anchor,
      }"
      :style="seatStyle(slot)"
      :disabled="busy"
      :draggable="!!slot.guest && !busy"
      :title="seatLabel(slot)"
      :aria-label="seatLabel(slot)"
      :aria-pressed="slot.guest?.id === selectedId"
      @click="emit('seat-tap', table, slot.seatNumber, slot.guest)"
      @dragstart="slot.guest && onDragStart($event, slot.guest)"
      @dragover.prevent
      @drop="onDrop($event, slot.seatNumber, slot.guest)"
    >
      <template v-if="slot.guest">
        <span class="seat-initials">{{ slot.anchor ? initials(slot.guest.name) : '·' }}</span>
        <span v-if="slot.anchor && slot.guest.partySize > 1" class="seat-party">×{{ slot.guest.partySize }}</span>
        <span class="seat-name">{{ slot.anchor ? slot.guest.name : '' }}</span>
      </template>
      <span v-else class="seat-number">{{ slot.seatNumber }}</span>
    </button>
  </div>
</template>
