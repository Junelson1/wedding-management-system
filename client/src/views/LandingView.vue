<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, MEAL_OPTIONS, type Settings } from '../api';

const settings = ref<Settings | null>(null);
const done = ref(false);
const error = ref('');
const submitting = ref(false);
const form = reactive({
  name: '',
  contact: '',
  attending: true,
  partySize: 1,
  mealPreference: 'No preference',
  notes: '',
});

onMounted(async () => {
  try {
    settings.value = await api.config();
    document.title = `${settings.value.coupleNames} — Wedding RSVP`;
  } catch {
    error.value = 'Could not load the invitation details. Please refresh.';
  }
});

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    await api.submitRsvp({ ...form });
    done.value = true;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Something went wrong.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="landing">
    <section class="hero">
      <p class="eyebrow">You're invited</p>
      <h1>{{ settings?.coupleNames || 'Our Wedding' }}</h1>
      <p v-if="settings?.weddingDate" class="detail">{{ settings.weddingDate }}</p>
      <p v-if="settings?.venue" class="detail">{{ settings.venue }}</p>
      <p v-if="settings?.message" class="message">{{ settings.message }}</p>
      <p v-if="settings?.rsvpDeadline" class="deadline">Please RSVP by {{ settings.rsvpDeadline }}</p>
    </section>

    <section class="card">
      <div v-if="done" class="thanks">
        <h2>Thank you, {{ form.name }}!</h2>
        <p v-if="form.attending">Your RSVP is saved — we can't wait to celebrate with you.</p>
        <p v-else>Your reply is saved. You'll be missed!</p>
      </div>
      <form v-else @submit.prevent="submit">
        <h2>RSVP</h2>
        <label>
          Your name
          <input v-model="form.name" required maxlength="120" autocomplete="name" />
        </label>
        <label>
          Phone or email
          <input v-model="form.contact" required maxlength="160" autocomplete="email" />
        </label>
        <fieldset>
          <legend>Will you attend?</legend>
          <label class="inline">
            <input v-model="form.attending" type="radio" :value="true" /> Joyfully accepts
          </label>
          <label class="inline">
            <input v-model="form.attending" type="radio" :value="false" /> Regretfully declines
          </label>
        </fieldset>
        <template v-if="form.attending">
          <label>
            Party size (including you)
            <input v-model.number="form.partySize" type="number" min="1" max="20" required />
          </label>
          <label>
            Meal preference
            <select v-model="form.mealPreference">
              <option v-for="meal in MEAL_OPTIONS" :key="meal">{{ meal }}</option>
            </select>
          </label>
        </template>
        <label>
          Notes (allergies, song requests, anything else)
          <textarea v-model="form.notes" rows="3" maxlength="1000" />
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button type="submit" :disabled="submitting">
          {{ submitting ? 'Sending…' : 'Send RSVP' }}
        </button>
      </form>
    </section>
    <footer><RouterLink to="/admin">Admin</RouterLink></footer>
  </main>
</template>
