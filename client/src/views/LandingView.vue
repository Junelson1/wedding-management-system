<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { api, MEAL_OPTIONS, type PublicContent } from '../api';

const content = ref<PublicContent | null>(null);
const settings = computed(() => content.value?.settings ?? null);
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
  wish: '',
});

// Countdown to settings.countdownAt (ISO datetime). Hidden when unset/past.
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
const countdown = computed(() => {
  const target = settings.value?.countdownAt ? new Date(settings.value.countdownAt).getTime() : NaN;
  if (!Number.isFinite(target) || target <= now.value) return null;
  const diff = target - now.value;
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor(diff / 3_600_000) % 24,
    minutes: Math.floor(diff / 60_000) % 60,
    seconds: Math.floor(diff / 1_000) % 60,
  };
});

async function load() {
  try {
    content.value = await api.content();
    document.title = `${content.value.settings.coupleNames} — Wedding`;
  } catch {
    error.value = 'Could not load the invitation details. Please refresh.';
  }
}

onMounted(() => {
  load();
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onUnmounted(() => clearInterval(timer));

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    await api.submitRsvp({ ...form });
    done.value = true;
    load(); // refresh wishes wall if a wish was sent with the RSVP
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Something went wrong.';
  } finally {
    submitting.value = false;
  }
}

const wishForm = reactive({ name: '', message: '' });
const wishDone = ref(false);
const wishError = ref('');
async function submitWish() {
  wishError.value = '';
  try {
    await api.submitWish(wishForm.name, wishForm.message);
    wishForm.message = '';
    wishDone.value = true;
    load();
  } catch (e) {
    wishError.value = e instanceof Error ? e.message : 'Something went wrong.';
  }
}

const lightbox = ref<string | null>(null);
</script>

<template>
  <main class="landing">
    <nav class="landing-nav">
      <a href="#story">Our story</a>
      <a href="#gallery">Gallery</a>
      <a href="#rundown">Rundown</a>
      <a href="#venue">Venue</a>
      <a href="#rsvp">RSVP</a>
      <a href="#wishes">Wishes</a>
    </nav>

    <section class="hero">
      <p class="eyebrow">You're invited</p>
      <h1>{{ settings?.coupleNames || 'Our Wedding' }}</h1>
      <img v-if="settings?.heroImageUrl" :src="settings.heroImageUrl" alt="" class="hero-img" />
      <p v-if="settings?.weddingDate" class="detail">{{ settings.weddingDate }}</p>
      <p v-if="settings?.venue" class="detail">{{ settings.venue }}</p>
      <p v-if="settings?.message" class="message">{{ settings.message }}</p>
      <p v-if="settings?.rsvpDeadline" class="deadline">Please RSVP by {{ settings.rsvpDeadline }}</p>
      <div v-if="countdown" class="countdown" aria-label="Countdown to the wedding">
        <div><strong>{{ countdown.days }}</strong><span>days</span></div>
        <div><strong>{{ countdown.hours }}</strong><span>hours</span></div>
        <div><strong>{{ countdown.minutes }}</strong><span>minutes</span></div>
        <div><strong>{{ countdown.seconds }}</strong><span>seconds</span></div>
      </div>
    </section>

    <section v-if="content?.story.length" id="story" class="card">
      <h2>Our story</h2>
      <div class="timeline">
        <article v-for="entry in content.story" :key="entry.id" class="timeline-item">
          <p v-if="entry.dateLabel" class="timeline-date">{{ entry.dateLabel }}</p>
          <h3>{{ entry.title }}</h3>
          <img v-if="entry.imageUrl" :src="entry.imageUrl" :alt="entry.title" loading="lazy" />
          <p v-if="entry.description">{{ entry.description }}</p>
        </article>
      </div>
    </section>

    <section id="gallery" class="card">
      <h2>Gallery</h2>
      <div v-if="content?.gallery.length" class="gallery-grid">
        <figure v-for="item in content.gallery" :key="item.id">
          <button type="button" class="gallery-thumb" @click="lightbox = item.imageUrl">
            <img :src="item.imageUrl" :alt="item.caption || 'Wedding photo'" loading="lazy" />
          </button>
          <figcaption v-if="item.caption">{{ item.caption }}</figcaption>
        </figure>
      </div>
      <div v-else class="gallery-grid" aria-hidden="true">
        <div v-for="n in 6" :key="n" class="gallery-placeholder"><span>Photo coming soon</span></div>
      </div>
    </section>

    <section v-if="content?.rundown.length" id="rundown" class="card">
      <h2>Rundown</h2>
      <ol class="rundown">
        <li v-for="item in content.rundown" :key="item.id">
          <span class="rundown-time">{{ item.timeLabel }}</span>
          <div>
            <strong>{{ item.title }}</strong>
            <p v-if="item.description">{{ item.description }}</p>
          </div>
        </li>
      </ol>
    </section>

    <section id="venue" class="card">
      <h2>Venue</h2>
      <p v-if="settings?.venue" class="detail">{{ settings.venue }}</p>
      <p v-if="settings?.venueAddress">{{ settings.venueAddress }}</p>
      <p v-if="!settings?.venue && !settings?.venueAddress" class="muted">Venue details coming soon.</p>
      <p v-if="settings?.mapsUrl">
        <a :href="settings.mapsUrl" target="_blank" rel="noopener">Open in Maps</a>
      </p>
      <template v-if="settings?.dressCode">
        <h3>Dress code</h3>
        <p>{{ settings.dressCode }}</p>
      </template>
    </section>

    <section v-if="settings?.giftInfo" class="card">
      <h2>Gift / angpao</h2>
      <p class="pre-line">{{ settings.giftInfo }}</p>
    </section>

    <section v-if="content?.faqs.length" class="card">
      <h2>FAQ</h2>
      <details v-for="faq in content.faqs" :key="faq.id" class="faq">
        <summary>{{ faq.question }}</summary>
        <p>{{ faq.answer }}</p>
      </details>
    </section>

    <section id="rsvp" class="card">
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
        <label>
          Leave a wish for the couple (shown on the wishes wall)
          <textarea v-model="form.wish" rows="2" maxlength="500" />
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button type="submit" :disabled="submitting">
          {{ submitting ? 'Sending…' : 'Send RSVP' }}
        </button>
      </form>
    </section>

    <section id="wishes" class="card">
      <h2>Wishes</h2>
      <div v-if="content?.wishes.length" class="wishes-wall">
        <article v-for="wish in content.wishes" :key="wish.id" class="wish">
          <p>{{ wish.message }}</p>
          <footer>— {{ wish.name }}</footer>
        </article>
      </div>
      <p v-else class="muted">No wishes yet — be the first to leave one.</p>
      <form @submit.prevent="submitWish">
        <h3>Leave a wish</h3>
        <label>Your name <input v-model="wishForm.name" required maxlength="120" /></label>
        <label>Message <textarea v-model="wishForm.message" required rows="2" maxlength="500" /></label>
        <p v-if="wishError" class="error">{{ wishError }}</p>
        <p v-if="wishDone" class="notice">Thank you — your wish is on the wall.</p>
        <button type="submit">Send wish</button>
      </form>
    </section>

    <footer><RouterLink to="/admin">Admin</RouterLink></footer>

    <div v-if="lightbox" class="lightbox" @click="lightbox = null">
      <img :src="lightbox" alt="Wedding photo" />
    </div>
  </main>
</template>
