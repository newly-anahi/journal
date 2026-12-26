<script setup lang="ts">
import { AddRow, Section } from "@journal/ui-common";
import { computed, onMounted, ref } from "vue";

import type { BucketListItem as Item } from "../api";
import { useBucketList } from "../composables/useBucketList";
import { useLoad } from "../composables/useLoad";
import { useToday } from "../composables/useToday";
import { sortBucketItems } from "../sort";
import PhoneBucketDialog from "./PhoneBucketDialog.vue";
import PhoneBucketRow from "./PhoneBucketRow.vue";
import PhoneList from "./PhoneList.vue";

const emit = defineEmits<{ ready: [] }>();

// Needs no entry: a completion links to a day by its done_date. An item stays
// on the list after being done, so "done" means done today.
const today = useToday();

const { items, loaded, loadBucketList } = useBucketList();
const { error: loadError, load } = useLoad();

onMounted(() => {
  if (!loaded.value) load(loadBucketList);
});

const sorted = computed(() => sortBucketItems(items.value, today.value));

// Whether the dialog for a new item is open.
const adding = ref(false);
// The item as opened: one deleted meanwhile keeps its dialog.
const opened = ref<Item | null>(null);
</script>

<template>
  <PhoneList
    class="phone-bucket-list"
    :loaded="loaded"
    :error="loadError"
    name="The bucket list"
    :retry="() => load(loadBucketList)"
    :is-empty="sorted.length === 0"
    empty="Things you want to do one day. Tick one each time you do it."
    @ready="emit('ready')"
  >
    <Section>
      <AddRow label="Add an item" @add="adding = true" />
      <PhoneBucketRow
        v-for="item in sorted"
        :key="item.id"
        :item="item"
        :date="today"
        @open="opened = item"
      />
    </Section>

    <PhoneBucketDialog v-if="adding" @close="adding = false" />
    <PhoneBucketDialog
      v-if="opened"
      :key="opened.id"
      :item="opened"
      @close="opened = null"
    />
  </PhoneList>
</template>
