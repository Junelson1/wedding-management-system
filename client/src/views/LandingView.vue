<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { api, MEAL_OPTIONS, type PublicContent } from '../api';
import { lang, mealLabel, setLang, t } from '../i18n';
// Falling-petals hero assets live at client/petals.mp4 + client/petals.jpg
// (uploaded to GitHub there); import them so Vite emits hashed files.
import petalsVideo from '../../petals.mp4';
import petalsPoster from '../../petals.jpg';
// Dummy 2D groom + bride illustration (client/hero-couple.jpg, uploaded
// to GitHub there like the petals assets; the bytes are WebP despite the
// .jpg name — browsers decode by content). Still fills gallery/story/
// venue placeholders; admin-set photos take precedence.
import coupleIllustration from '../../hero-couple.jpg';
// Real couple cutout on cream (client/hero-bg.jpg, uploaded to
// GitHub there). This is the hero background figure unless an admin
// hero photo is set.
import couplePhoto from '../../hero-bg.jpg';
// Stylish JQ monogram (client/JQ.jpg, uploaded to GitHub there).
import monogramImage from '../../JQ.jpg';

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

// "Junelson & Partner" -> ["Junelson", "Partner"] for the stacked hero names
// and the J·P monogram. Falls back gracefully for a single name.
const nameParts = computed(() => {
  const raw = settings.value?.coupleNames?.trim() || t.value.ourWedding;
  const parts = raw.split(/\s*(?:&|\band\b)\s*/i).filter(Boolean);
  return parts.length ? parts : [raw];
});
const monogram = computed(() =>
  nameParts.value.map((p) => p.trim().charAt(0).toUpperCase()).filter(Boolean).join(' · '),
);

// Countdown target. The displayed weddingDate text ("Saturday, 6 June
// 2027") is what guests read, so it wins whenever countdownAt disagrees
// with it (e.g. countdownAt accidentally left at today): use countdownAt
// only when it falls on the same calendar day, keeping its exact time.
// Hidden when no future target can be derived.
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
const countdownTarget = computed(() => {
  const raw = settings.value?.countdownAt ? new Date(settings.value.countdownAt).getTime() : NaN;
  const dateText = settings.value?.weddingDate?.replace(/^[A-Za-z]+,\s*/, '') ?? '';
  const parsed = dateText ? new Date(dateText) : null;
  if (parsed && Number.isFinite(parsed.getTime())) {
    const sameDay =
      Number.isFinite(raw) &&
      new Date(raw).getFullYear() === parsed.getFullYear() &&
      new Date(raw).getMonth() === parsed.getMonth() &&
      new Date(raw).getDate() === parsed.getDate();
    if (sameDay) return raw;
    // Noon local time, so timezone offsets never shift the day count.
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12).getTime();
  }
  return raw;
});
const countdown = computed(() => {
  const target = countdownTarget.value;
  if (!Number.isFinite(target) || target <= now.value) return null;
  const diff = target - now.value;
  return [
    { value: Math.floor(diff / 86_400_000), label: t.value.days },
    { value: Math.floor(diff / 3_600_000) % 24, label: t.value.hours },
    { value: Math.floor(diff / 60_000) % 60, label: t.value.minutes },
    { value: Math.floor(diff / 1_000) % 60, label: t.value.seconds },
  ];
});

// Gentle scroll-reveal; CSS disables it under prefers-reduced-motion, and
// elements are visible by default if IntersectionObserver is unavailable.
const vReveal = {
  mounted(el: HTMLElement) {
    if (!('IntersectionObserver' in window)) return;
    el.classList.add('reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add('in');
            io.disconnect();
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    io.observe(el);
  },
};

async function load() {
  try {
    content.value = await api.content();
    document.title = `${content.value.settings.coupleNames} — ${t.value.wedding}`;
  } catch {
    error.value = t.value.loadError;
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') lightbox.value = null;
}

onMounted(() => {
  load();
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
  window.addEventListener('keydown', onKeydown);
});
onUnmounted(() => {
  clearInterval(timer);
  window.removeEventListener('keydown', onKeydown);
});

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    await api.submitRsvp({ ...form });
    done.value = true;
    load(); // refresh wishes wall if a wish was sent with the RSVP
  } catch (e) {
    error.value = lang.value === 'id' ? t.value.genericError : e instanceof Error ? e.message : t.value.genericError;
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
    wishError.value = lang.value === 'id' ? t.value.genericError : e instanceof Error ? e.message : t.value.genericError;
  }
}

const lightbox = ref<{ src: string; caption: string } | null>(null);

// Falling-petals hero video. CSS hides it under prefers-reduced-motion
// (poster shows instead); also pause it there so it never plays unseen.
const heroVideo = ref<HTMLVideoElement | null>(null);
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    heroVideo.value?.pause();
  }
});
</script>

<template>
  <main class="landing">
    <nav class="landing-nav" :aria-label="t.invitation">
      <a class="nav-monogram" href="#top" :aria-label="t.backToTop"><img :src="monogramImage" alt="JQ" /></a>
      <div class="nav-links">
        <a v-if="content?.story.length" href="#story">{{ t.navStory }}</a>
        <a href="#gallery">{{ t.navGallery }}</a>
        <a v-if="content?.rundown.length" href="#rundown">{{ t.navRundown }}</a>
        <a href="#venue">{{ t.navVenue }}</a>
        <a href="#wishes">{{ t.navWishes }}</a>
        <a class="nav-rsvp" href="#rsvp">RSVP</a>
        <div class="lang-switch" role="group" aria-label="Language / Bahasa">
          <button type="button" :class="{ active: lang === 'en' }" :aria-pressed="lang === 'en'" @click="setLang('en')">EN</button>
          <span aria-hidden="true">|</span>
          <button type="button" :class="{ active: lang === 'id' }" :aria-pressed="lang === 'id'" @click="setLang('id')">ID</button>
        </div>
      </div>
    </nav>

    <!-- ── Hero ─────────────────────────────────────────────── -->
    <header id="top" class="hero">
      <!-- Real falling-petals video background (muted loop); poster is the
           still shown before load and under prefers-reduced-motion. -->
      <img class="hero-poster" :src="petalsPoster" alt="" aria-hidden="true" />
      <video
        ref="heroVideo"
        class="hero-video"
        :src="petalsVideo"
        :poster="petalsPoster"
        autoplay
        muted
        loop
        playsinline
        preload="auto"
        aria-hidden="true"
        tabindex="-1"
      ></video>
      <div class="hero-veil" aria-hidden="true"></div>
      <!-- Prominent circular floral wreath framing the couple:
           double gold circle with large pastel rose/lavender/peach
           clusters all the way around, like the in-app invitation. -->
      <svg class="hero-flower-circle" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <g id="wreath-flower-a">
            <ellipse cx="-24" cy="10" rx="20" ry="8" fill="#8fae87" transform="rotate(-32 -24 10)" />
            <ellipse cx="24" cy="12" rx="19" ry="8" fill="#7d9c78" transform="rotate(28 24 12)" />
            <circle cx="-15" cy="-5" r="18" fill="#efa9c2" />
            <circle cx="15" cy="-7" r="16" fill="#cdbcf0" />
            <circle cx="0" cy="9" r="19" fill="#f5bfd2" />
            <circle cx="0" cy="9" r="7" fill="#dd6f9c" />
            <circle cx="-15" cy="-5" r="6" fill="#c4527f" />
            <circle cx="15" cy="-7" r="5.5" fill="#9378c8" />
          </g>
          <g id="wreath-flower-b">
            <ellipse cx="-23" cy="11" rx="19" ry="8" fill="#7d9c78" transform="rotate(-28 -23 11)" />
            <ellipse cx="23" cy="9" rx="20" ry="8" fill="#8fae87" transform="rotate(34 23 9)" />
            <circle cx="-14" cy="-6" r="17" fill="#f3c99b" />
            <circle cx="15" cy="-4" r="18" fill="#efa9c2" />
            <circle cx="1" cy="10" r="17" fill="#ddd0f5" />
            <circle cx="1" cy="10" r="6.5" fill="#a68bd4" />
            <circle cx="-14" cy="-6" r="6" fill="#d98e4f" />
            <circle cx="15" cy="-4" r="6.5" fill="#c4527f" />
          </g>
        </defs>
        <circle cx="300" cy="300" r="260" fill="rgba(255,250,244,.30)" stroke="#b9924a" stroke-width="3" />
        <circle cx="300" cy="300" r="240" fill="none" stroke="#d9be82" stroke-width="1.6" />
        <use href="#wreath-flower-a" transform="translate(300 40) scale(1.55)" />
        <use href="#wreath-flower-b" transform="translate(430 75) scale(1.35)" />
        <use href="#wreath-flower-a" transform="translate(525 170) scale(1.35)" />
        <use href="#wreath-flower-b" transform="translate(560 300) scale(1.55)" />
        <use href="#wreath-flower-a" transform="translate(525 430) scale(1.35)" />
        <use href="#wreath-flower-b" transform="translate(430 525) scale(1.35)" />
        <use href="#wreath-flower-a" transform="translate(300 560) scale(1.55)" />
        <use href="#wreath-flower-b" transform="translate(170 525) scale(1.35)" />
        <use href="#wreath-flower-a" transform="translate(75 430) scale(1.35)" />
        <use href="#wreath-flower-b" transform="translate(40 300) scale(1.55)" />
        <use href="#wreath-flower-a" transform="translate(75 170) scale(1.35)" />
        <use href="#wreath-flower-b" transform="translate(170 75) scale(1.35)" />
      </svg>
      <!-- Real couple cutout (or admin hero photo) as the hero
           background itself, anchored bottom-centre, full length with
           heads clear of the names above. -->
      <img
        class="hero-bg-figure"
        :src="settings?.heroImageUrl || couplePhoto"
        :alt="settings?.heroImageUrl ? '' : t.coupleAlt"
      />
      <svg class="floral floral-tl" viewBox="0 0 220 220" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1">
          <path d="M6 214 C10 130 40 60 110 22 C150 2 190 0 214 6" opacity=".55" />
          <path d="M0 160 C34 120 78 96 132 88" opacity=".4" />
        </g>
        <g fill="currentColor">
          <circle cx="112" cy="24" r="17" opacity=".16" /><circle cx="86" cy="42" r="11" opacity=".2" />
          <circle cx="140" cy="14" r="9" opacity=".22" /><circle cx="52" cy="78" r="8" opacity=".18" />
          <circle cx="168" cy="8" r="6" opacity=".25" /><circle cx="30" cy="118" r="6" opacity=".16" />
        </g>
        <g fill="none" stroke="currentColor" stroke-width="1" opacity=".7">
          <path d="M112 7c4 8 4 16 0 24-4-8-4-16 0-24Z" /><path d="M95 24c8-4 16-4 24 0-8 4-16 4-24 0Z" />
          <ellipse cx="70" cy="58" rx="13" ry="5" transform="rotate(-38 70 58)" />
          <ellipse cx="40" cy="96" rx="11" ry="4.5" transform="rotate(-52 40 96)" />
        </g>
      </svg>
      <svg class="floral floral-br" viewBox="0 0 220 220" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-width="1">
          <path d="M6 214 C10 130 40 60 110 22 C150 2 190 0 214 6" opacity=".55" />
          <path d="M0 160 C34 120 78 96 132 88" opacity=".4" />
        </g>
        <g fill="currentColor">
          <circle cx="112" cy="24" r="17" opacity=".16" /><circle cx="86" cy="42" r="11" opacity=".2" />
          <circle cx="140" cy="14" r="9" opacity=".22" /><circle cx="52" cy="78" r="8" opacity=".18" />
          <circle cx="168" cy="8" r="6" opacity=".25" /><circle cx="30" cy="118" r="6" opacity=".16" />
        </g>
        <g fill="none" stroke="currentColor" stroke-width="1" opacity=".7">
          <path d="M112 7c4 8 4 16 0 24-4-8-4-16 0-24Z" /><path d="M95 24c8-4 16-4 24 0-8 4-16 4-24 0Z" />
          <ellipse cx="70" cy="58" rx="13" ry="5" transform="rotate(-38 70 58)" />
          <ellipse cx="40" cy="96" rx="11" ry="4.5" transform="rotate(-52 40 96)" />
        </g>
      </svg>

      <div class="hero-inner" v-reveal>
        <div class="monogram monogram-image"><img :src="monogramImage" alt="JQ" /></div>
        <p class="script">{{ t.together }}</p>
        <p class="eyebrow">{{ t.request }}</p>
        <h1 class="hero-names">
          <template v-for="(part, i) in nameParts" :key="i">
            <span v-if="i" class="amp" aria-hidden="true">&amp;</span>
            <span class="hero-name">{{ part }}</span>
          </template>
        </h1>

        <p v-if="settings?.weddingDate" class="hero-date-slim">{{ settings.weddingDate }}</p>
      </div>
      <a class="scroll-cue" href="#story" :aria-label="t.scrollDown"><span></span></a>
    </header>

    <!-- Date details strip below the hero so nothing covers the couple -->
    <section class="hero-strip" aria-label="Wedding date and countdown">
      <div class="hero-strip-inner" v-reveal>
        <p v-if="settings?.venue" class="hero-venue">{{ settings.venue }}</p>
        <p v-if="settings?.message" class="hero-message">{{ settings.message }}</p>
        <div v-if="countdown" class="countdown" :aria-label="t.countdownAria">
          <div v-for="unit in countdown" :key="unit.label" class="count-unit">
            <strong>{{ String(unit.value).padStart(2, '0') }}</strong>
            <span>{{ unit.label }}</span>
          </div>
        </div>
        <a class="btn-lux" href="#rsvp">{{ t.replyButton }}</a>
        <p v-if="settings?.rsvpDeadline" class="deadline">{{ t.deadline(settings.rsvpDeadline) }}</p>
      </div>
    </section>

    <!-- ── Our story ────────────────────────────────────────── -->
    <section v-if="content?.story.length" id="story" class="section">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.storyScript }}</p>
        <h2>{{ t.storyHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <article
        v-for="(entry, i) in content.story"
        :key="entry.id"
        class="story-row"
        :class="{ flip: i % 2 === 1 }"
        v-reveal
      >
        <figure class="story-photo">
          <img
            :src="entry.imageUrl || coupleIllustration"
            :alt="entry.imageUrl ? entry.title : t.illustrationAlt"
            loading="lazy"
          />
        </figure>
        <div class="story-text">
          <p v-if="entry.dateLabel" class="eyebrow">{{ entry.dateLabel }}</p>
          <h3>{{ entry.title }}</h3>
          <p v-if="entry.description">{{ entry.description }}</p>
        </div>
      </article>
    </section>

    <!-- ── Gallery ──────────────────────────────────────────── -->
    <section id="gallery" class="section section-tint">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.galleryScript }}</p>
        <h2>{{ t.galleryHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <div v-if="content?.gallery.length" class="gallery-masonry">
        <figure v-for="(item, i) in content.gallery" :key="item.id" v-reveal :style="{ transitionDelay: `${(i % 3) * 90}ms` }">
          <button
            type="button"
            class="gallery-thumb"
            :aria-label="item.caption ? t.enlargePhotoCaption(item.caption) : t.enlargePhoto"
            @click="lightbox = { src: item.imageUrl, caption: item.caption }"
          >
            <img :src="item.imageUrl" :alt="item.caption || t.weddingPhoto" loading="lazy" />
            <span v-if="item.caption" class="gallery-caption">{{ item.caption }}</span>
          </button>
        </figure>
      </div>
      <div v-else class="gallery-masonry" aria-hidden="true">
        <div v-for="n in 6" :key="n" class="gallery-placeholder" :class="`ph-${n}`">
          <img :src="coupleIllustration" alt="" loading="lazy" />
        </div>
      </div>
    </section>

    <!-- ── Rundown ──────────────────────────────────────────── -->
    <section v-if="content?.rundown.length" id="rundown" class="section">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.rundownScript }}</p>
        <h2>{{ t.rundownHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <ol class="rundown">
        <li v-for="(item, i) in content.rundown" :key="item.id" :class="{ flip: i % 2 === 1 }" v-reveal>
          <div class="rundown-card">
            <p class="rundown-time">{{ item.timeLabel }}</p>
            <h3>{{ item.title }}</h3>
            <p v-if="item.description" class="rundown-desc">{{ item.description }}</p>
          </div>
          <span class="rundown-dot" aria-hidden="true"></span>
        </li>
      </ol>
    </section>

    <!-- ── Venue ────────────────────────────────────────────── -->
    <section id="venue" class="section section-tint">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.venueScript }}</p>
        <h2>{{ t.venueHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <div class="venue-block" v-reveal>
        <p v-if="settings?.venue" class="venue-name">{{ settings.venue }}</p>
        <p v-if="settings?.venueAddress" class="venue-address">{{ settings.venueAddress }}</p>
        <figure v-if="!settings?.venue && !settings?.venueAddress" class="venue-figures">
          <img :src="coupleIllustration" :alt="t.illustrationAlt" loading="lazy" />
        </figure>
        <a v-if="settings?.mapsUrl" class="btn-outline" :href="settings.mapsUrl" target="_blank" rel="noopener">
          {{ t.viewOnMaps }}
        </a>
        <template v-if="settings?.dressCode">
          <div class="ornament small" aria-hidden="true"><span></span><i></i><span></span></div>
          <p class="eyebrow">{{ t.dressCode }}</p>
          <p class="dress-code">{{ settings.dressCode }}</p>
        </template>
      </div>
    </section>

    <!-- ── Gift ─────────────────────────────────────────────── -->
    <section v-if="settings?.giftInfo" class="section">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.giftScript }}</p>
        <h2>{{ t.giftHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <p class="gift-text pre-line" v-reveal>{{ settings.giftInfo }}</p>
    </section>

    <!-- ── FAQ ──────────────────────────────────────────────── -->
    <section v-if="content?.faqs.length" class="section section-narrow">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.faqScript }}</p>
        <h2>{{ t.faqHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <details v-for="faq in content.faqs" :key="faq.id" class="faq" v-reveal>
        <summary>{{ faq.question }}<span class="faq-mark" aria-hidden="true"></span></summary>
        <p>{{ faq.answer }}</p>
      </details>
    </section>

    <!-- ── RSVP reply card ──────────────────────────────────── -->
    <section id="rsvp" class="section">
      <div class="reply-card" v-reveal>
        <div v-if="done" class="thanks">
          <div class="monogram small" aria-hidden="true"><span>{{ monogram }}</span></div>
          <p class="script">{{ t.merci }}</p>
          <h2>{{ t.thanksHeading(form.name) }}</h2>
          <p v-if="form.attending">{{ t.thanksAttending }}</p>
          <p v-else>{{ t.thanksDeclined }}</p>
        </div>
        <form v-else @submit.prevent="submit">
          <div class="section-head">
            <p class="script">{{ t.rsvpScript }}</p>
            <h2>RSVP</h2>
            <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
            <p v-if="settings?.rsvpDeadline" class="deadline">{{ t.deadline(settings.rsvpDeadline) }}</p>
          </div>

          <div class="field">
            <label for="rsvp-name">{{ t.yourName }}</label>
            <input id="rsvp-name" v-model="form.name" required maxlength="120" autocomplete="name" :placeholder="t.fullName" />
          </div>
          <div class="field">
            <label for="rsvp-contact">{{ t.contact }} <span class="optional">{{ t.optional }}</span></label>
            <input id="rsvp-contact" v-model="form.contact" maxlength="160" autocomplete="email" :placeholder="t.contactPlaceholder" />
          </div>

          <fieldset class="attend">
            <legend>{{ t.willYouJoin }}</legend>
            <div class="attend-options">
              <label class="attend-option" :class="{ chosen: form.attending }">
                <input v-model="form.attending" type="radio" :value="true" />
                <span class="attend-title">{{ t.accepts }}</span>
                <span class="attend-sub">{{ t.acceptsSub }}</span>
              </label>
              <label class="attend-option" :class="{ chosen: !form.attending }">
                <input v-model="form.attending" type="radio" :value="false" />
                <span class="attend-title">{{ t.declines }}</span>
                <span class="attend-sub">{{ t.declinesSub }}</span>
              </label>
            </div>
          </fieldset>

          <div v-if="form.attending" class="field-row">
            <div class="field">
              <label for="rsvp-party">{{ t.partySize }}</label>
              <input id="rsvp-party" v-model.number="form.partySize" type="number" min="1" max="20" required />
            </div>
            <div class="field">
              <label for="rsvp-meal">{{ t.mealPreference }}</label>
              <select id="rsvp-meal" v-model="form.mealPreference">
                <option v-for="meal in MEAL_OPTIONS" :key="meal" :value="meal">{{ mealLabel(meal) }}</option>
              </select>
            </div>
          </div>

          <div v-if="form.attending" class="field">
            <label for="rsvp-notes">{{ t.notes }} <span class="optional">{{ t.notesHint }}</span></label>
            <textarea id="rsvp-notes" v-model="form.notes" rows="2" maxlength="1000" />
          </div>
          <div class="field">
            <label for="rsvp-wish">{{ t.wishForCouple }} <span class="optional">{{ t.wishHint }}</span></label>
            <textarea id="rsvp-wish" v-model="form.wish" rows="2" maxlength="500" />
          </div>

          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <button type="submit" class="btn-lux btn-submit" :disabled="submitting">
            {{ submitting ? t.sending : t.sendReply }}
          </button>
        </form>
      </div>
    </section>

    <!-- ── Wishes ───────────────────────────────────────────── -->
    <section id="wishes" class="section section-tint">
      <div class="section-head" v-reveal>
        <p class="script">{{ t.wishesScript }}</p>
        <h2>{{ t.wishesHeading }}</h2>
        <div class="ornament" aria-hidden="true"><span></span><i></i><span></span></div>
      </div>
      <div v-if="content?.wishes.length" class="wishes-wall">
        <article v-for="(wish, i) in content.wishes" :key="wish.id" class="wish" v-reveal :style="{ transitionDelay: `${(i % 3) * 90}ms` }">
          <p>{{ wish.message }}</p>
          <footer>{{ wish.name }}</footer>
        </article>
      </div>
      <p v-else class="muted center">{{ t.noWishes }}</p>

      <form class="wish-form" @submit.prevent="submitWish" v-reveal>
        <div class="field">
          <label for="wish-name">{{ t.yourName }}</label>
          <input id="wish-name" v-model="wishForm.name" required maxlength="120" autocomplete="name" />
        </div>
        <div class="field">
          <label for="wish-message">{{ t.yourWish }}</label>
          <textarea id="wish-message" v-model="wishForm.message" required rows="2" maxlength="500" />
        </div>
        <p v-if="wishError" class="error" role="alert">{{ wishError }}</p>
        <p v-if="wishDone" class="notice">{{ t.wishThanks }}</p>
        <button type="submit" class="btn-outline">{{ t.leaveWish }}</button>
      </form>
    </section>

    <footer class="site-footer">
      <div class="monogram small" aria-hidden="true"><span>{{ monogram }}</span></div>
      <p class="footer-names">{{ settings?.coupleNames || t.ourWedding }}</p>
      <p v-if="settings?.weddingDate" class="footer-date">{{ settings.weddingDate }}</p>
    </footer>

    <div v-if="lightbox" class="lightbox" role="dialog" aria-modal="true" :aria-label="t.photo" @click="lightbox = null">
      <button type="button" class="lightbox-close" :aria-label="t.closePhoto" @click="lightbox = null">×</button>
      <figure @click.stop>
        <img :src="lightbox.src" :alt="lightbox.caption || t.weddingPhoto" />
        <figcaption v-if="lightbox.caption">{{ lightbox.caption }}</figcaption>
      </figure>
    </div>
  </main>
</template>
