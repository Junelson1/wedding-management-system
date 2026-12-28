import { computed, ref } from 'vue';

// Guest-facing language: English or Bahasa Indonesia. Admin stays English.
// Only UI chrome translates — admin-entered content (names, venue, story,
// FAQ text…) is shown exactly as entered in both languages.
export type Lang = 'en' | 'id';

const LANG_KEY = 'wedding-lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch { /* storage unavailable */ }
  return navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export const lang = ref<Lang>(initialLang());

export function setLang(next: Lang) {
  lang.value = next;
  document.documentElement.lang = next === 'id' ? 'id' : 'en';
  try { localStorage.setItem(LANG_KEY, next); } catch { /* ignore */ }
}

const en = {
  invitation: 'Invitation',
  backToTop: 'Back to top',
  navStory: 'Story',
  navGallery: 'Gallery',
  navRundown: 'Rundown',
  navVenue: 'Venue',
  navWishes: 'Wishes',
  ourWedding: 'Our Wedding',
  wedding: 'Wedding',
  together: 'Together with their families',
  request: 'Request the honour of your presence',
  illustrationAlt: 'Illustration of the groom and bride under a floral arch',
  coupleAlt: 'The bride and groom',
  countdownAria: 'Countdown to the wedding',
  days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds',
  replyButton: 'Reply to the invitation',
  deadline: (date: string) => `Kindly respond by ${date}`,
  scrollDown: 'Scroll down',
  storyScript: 'How it began',
  storyHeading: 'Our Story',
  galleryScript: 'Moments',
  galleryHeading: 'The Gallery',
  enlargePhoto: 'Enlarge photo',
  enlargePhotoCaption: (caption: string) => `Enlarge photo: ${caption}`,
  weddingPhoto: 'Wedding photo',
  rundownScript: 'The celebration',
  rundownHeading: 'Order of Events',
  venueScript: 'Where',
  venueHeading: 'The Venue',
  viewOnMaps: 'View on Maps',
  dressCode: 'Dress code',
  giftScript: 'With gratitude',
  giftHeading: 'Wedding Gift',
  faqScript: 'Good to know',
  faqHeading: 'Questions',
  merci: 'Merci',
  thanksHeading: (name: string) => `Thank you, ${name}`,
  thanksAttending: 'Your reply is received — we cannot wait to celebrate with you.',
  thanksDeclined: 'Your reply is received. You will be dearly missed.',
  rsvpScript: "Répondez s'il vous plaît",
  yourName: 'Your name',
  fullName: 'Full name',
  contact: 'Phone or email',
  optional: 'optional',
  contactPlaceholder: 'How we may reach you',
  willYouJoin: 'Will you join us?',
  accepts: 'Joyfully Accepts',
  acceptsSub: "Wouldn't miss it",
  declines: 'Regretfully Declines',
  declinesSub: 'Celebrating from afar',
  partySize: 'Party size, including you',
  mealPreference: 'Meal preference',
  notes: 'Notes',
  notesHint: 'allergies, song requests…',
  wishForCouple: 'A wish for the couple',
  wishHint: 'shown on the wishes wall',
  sending: 'Sending…',
  sendReply: 'Send Reply',
  wishesScript: 'Words of love',
  wishesHeading: 'Wishes',
  noWishes: 'No wishes yet — be the first to leave one.',
  yourWish: 'Your wish',
  wishThanks: 'Thank you — your wish is on the wall.',
  leaveWish: 'Leave a Wish',
  photo: 'Photo',
  closePhoto: 'Close photo',
  loadError: 'Could not load the invitation details. Please refresh.',
  genericError: 'Something went wrong.',
  meals: { 'No preference': 'No preference', Vegan: 'Vegan', 'Non-vegan': 'Non-vegan' } as Record<string, string>,
};

const id: typeof en = {
  invitation: 'Undangan',
  backToTop: 'Kembali ke atas',
  navStory: 'Kisah',
  navGallery: 'Galeri',
  navRundown: 'Susunan Acara',
  navVenue: 'Lokasi',
  navWishes: 'Ucapan',
  ourWedding: 'Pernikahan Kami',
  wedding: 'Pernikahan',
  together: 'Dengan memohon rahmat dan ridho-Nya',
  request: 'Mengundang Bapak/Ibu/Saudara/i untuk hadir',
  illustrationAlt: 'Ilustrasi mempelai pria dan wanita di bawah lengkungan bunga',
  coupleAlt: 'Mempelai pria dan wanita',
  countdownAria: 'Hitung mundur menuju hari pernikahan',
  days: 'Hari', hours: 'Jam', minutes: 'Menit', seconds: 'Detik',
  replyButton: 'Konfirmasi Kehadiran',
  deadline: (date: string) => `Mohon konfirmasi sebelum ${date}`,
  scrollDown: 'Gulir ke bawah',
  storyScript: 'Awal kisah kami',
  storyHeading: 'Kisah Kami',
  galleryScript: 'Momen indah',
  galleryHeading: 'Galeri',
  enlargePhoto: 'Perbesar foto',
  enlargePhotoCaption: (caption: string) => `Perbesar foto: ${caption}`,
  weddingPhoto: 'Foto pernikahan',
  rundownScript: 'Perayaan kami',
  rundownHeading: 'Susunan Acara',
  venueScript: 'Tempat acara',
  venueHeading: 'Lokasi Acara',
  viewOnMaps: 'Lihat di Peta',
  dressCode: 'Kode busana',
  giftScript: 'Dengan penuh syukur',
  giftHeading: 'Tanda Kasih',
  faqScript: 'Perlu diketahui',
  faqHeading: 'Pertanyaan',
  merci: 'Terima kasih',
  thanksHeading: (name: string) => `Terima kasih, ${name}`,
  thanksAttending: 'Konfirmasi Anda telah kami terima — kami tidak sabar merayakannya bersama Anda.',
  thanksDeclined: 'Konfirmasi Anda telah kami terima. Kehadiran Anda akan sangat kami rindukan.',
  rsvpScript: 'Konfirmasi Kehadiran',
  yourName: 'Nama Anda',
  fullName: 'Nama lengkap',
  contact: 'Telepon atau email',
  optional: 'opsional',
  contactPlaceholder: 'Agar kami dapat menghubungi Anda',
  willYouJoin: 'Apakah Anda akan hadir?',
  accepts: 'Hadir dengan Senang Hati',
  acceptsSub: 'Tidak akan melewatkannya',
  declines: 'Berhalangan Hadir',
  declinesSub: 'Merayakan dari jauh',
  partySize: 'Jumlah tamu, termasuk Anda',
  mealPreference: 'Pilihan hidangan',
  notes: 'Catatan',
  notesHint: 'alergi, permintaan lagu…',
  wishForCouple: 'Ucapan untuk mempelai',
  wishHint: 'ditampilkan di dinding ucapan',
  sending: 'Mengirim…',
  sendReply: 'Kirim Konfirmasi',
  wishesScript: 'Kata-kata penuh cinta',
  wishesHeading: 'Ucapan & Doa',
  noWishes: 'Belum ada ucapan — jadilah yang pertama memberikan ucapan.',
  yourWish: 'Ucapan Anda',
  wishThanks: 'Terima kasih — ucapan Anda telah tampil di dinding ucapan.',
  leaveWish: 'Kirim Ucapan',
  photo: 'Foto',
  closePhoto: 'Tutup foto',
  loadError: 'Gagal memuat detail undangan. Silakan muat ulang halaman.',
  genericError: 'Terjadi kesalahan. Silakan coba lagi.',
  meals: { 'No preference': 'Tanpa preferensi', Vegan: 'Vegan', 'Non-vegan': 'Non-vegan' },
};

export const t = computed(() => (lang.value === 'id' ? id : en));

// Meal display label; the stored value stays the English option string.
export const mealLabel = (meal: string) => t.value.meals[meal] ?? meal;
