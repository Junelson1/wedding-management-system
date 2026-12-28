<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, setToken } from '../api';

const password = ref('');
const error = ref('');
const router = useRouter();

async function login() {
  error.value = '';
  try {
    const { token } = await api.login(password.value);
    setToken(token);
    await router.push('/admin');
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Login failed.';
  }
}
</script>

<template>
  <main class="landing">
    <section class="card narrow">
      <h2>Admin login</h2>
      <form @submit.prevent="login">
        <label>
          Password
          <input v-model="password" type="password" required autocomplete="current-password" />
        </label>
        <p v-if="error" class="error">{{ error }}</p>
        <button type="submit">Log in</button>
      </form>
      <p><RouterLink to="/">← Back to RSVP page</RouterLink></p>
    </section>
  </main>
</template>
