<script src="./BaudRate.js"></script>

<template>
  <div ref="root" class="baud-picker" @focusout="leave">
    <input
      id="integrated-baud"
      ref="input"
      :value="modelValue"
      :disabled="disabled"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      role="combobox"
      aria-label="波特率"
      aria-autocomplete="none"
      aria-controls="integrated-baud-options"
      :aria-expanded="expanded"
      :aria-activedescendant="expanded ? `baud-option-${highlighted}` : undefined"
      title="选择常用波特率，或直接输入正整数"
      @input="update"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="confirmSelection"
      @keydown.esc.prevent="expanded = false"
    />
    <button
      class="baud-toggle"
      type="button"
      aria-label="选择常用波特率"
      aria-controls="integrated-baud-options"
      :aria-expanded="expanded"
      :disabled="disabled"
      title="展开常用波特率"
      @mousedown.prevent
      @click="toggle"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </button>
    <ul v-if="expanded" id="integrated-baud-options" class="baud-options" role="listbox" aria-label="常用波特率">
      <li
        v-for="(rate, index) in rates"
        :id="`baud-option-${index}`"
        :key="rate"
        role="option"
        :aria-selected="Number(modelValue) === rate"
        :data-highlighted="highlighted === index"
        @mousedown.prevent
        @mouseenter="highlighted = index"
        @click="select(rate)"
      >
        {{ rate }}
      </li>
    </ul>
  </div>
</template>

<style src="./BaudRate.css"></style>
