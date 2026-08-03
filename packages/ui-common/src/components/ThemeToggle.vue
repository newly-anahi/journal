<script setup lang="ts">
import { Moon, Sun } from "lucide-vue-next";

import { useTheme } from "../composables/useTheme";
import Button from "./Button.vue";
import Icon from "./Icon.vue";

const { theme, toggleTheme } = useTheme();
</script>

<template>
  <Button block @click="toggleTheme">
    <Icon :icon="theme === 'dark' ? Sun : Moon" />
    {{ theme === "dark" ? "Light mode" : "Dark mode" }}
  </Button>
</template>
