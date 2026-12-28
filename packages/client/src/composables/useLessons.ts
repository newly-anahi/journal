import { ref } from "vue";

import {
  api,
  type CreateLessonBody,
  type Lesson,
  type UpdateLessonBody,
} from "../api";
import { createReload, createSharedLoad } from "../reload";

// Module-level singleton: one shared list, no duplicate fetches.
const lessons = ref<Lesson[]>([]);
const loaded = ref(false);

async function fetchLessons() {
  lessons.value = await api.lessons.list();
  loaded.value = true;
}

const loadLessons = createSharedLoad(fetchLessons);

const refreshLessons = createReload(lessons, () => api.lessons.list());

async function reloadLessons() {
  if (loaded.value) await refreshLessons();
  else await loadLessons();
}

async function createLesson(body: CreateLessonBody) {
  const created = await api.lessons.create(body);

  // A reload, or an earlier send, may have listed it.
  const index = lessons.value.findIndex((lesson) => lesson.id === created.id);
  if (index === -1) lessons.value.push(created);
  else lessons.value[index] = created;
}

async function updateLesson(id: string, body: UpdateLessonBody) {
  const updated = await api.lessons.update(id, body);
  const index = lessons.value.findIndex((lesson) => lesson.id === id);
  if (index !== -1) lessons.value[index] = updated;
}

async function removeLesson(id: string) {
  await api.lessons.remove(id);
  lessons.value = lessons.value.filter((lesson) => lesson.id !== id);
}

export function useLessons() {
  return {
    lessons,
    loaded,
    loadLessons,
    reloadLessons,
    createLesson,
    updateLesson,
    removeLesson,
  };
}
