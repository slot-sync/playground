<script lang="ts">
  import { onMount } from 'svelte';
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
  import { json, jsonParseLinter } from '@codemirror/lang-json';
  import {
    bracketMatching,
    HighlightStyle,
    indentOnInput,
    syntaxHighlighting,
  } from '@codemirror/language';
  import { linter } from '@codemirror/lint';
  import { EditorState } from '@codemirror/state';
  import { EditorView, keymap } from '@codemirror/view';
  import { tags } from '@lezer/highlight';

  let {
    value = $bindable(''),
    ariaLabel = '',
    minHeight = '148px',
  }: { value?: string; ariaLabel?: string; minHeight?: string } = $props();

  const highlight = HighlightStyle.define([
    { tag: tags.propertyName, color: 'var(--syn-key)' },
    { tag: [tags.string, tags.special(tags.string)], color: 'var(--syn-string)' },
    { tag: [tags.number, tags.bool, tags.null], color: 'var(--syn-number)' },
    { tag: tags.invalid, color: 'var(--destructive)' },
    { tag: [tags.separator, tags.punctuation], color: 'var(--muted-foreground)' },
  ]);

  const editorTheme = EditorView.theme({
    '&': { fontSize: '12.5px', color: 'var(--foreground)', backgroundColor: 'transparent' },
    '&.cm-focused': { outline: 'none' },
    '.cm-content': { padding: '9px 0', caretColor: 'var(--foreground)' },
    '.cm-line': { padding: '0 10px' },
    '.cm-scroller': { fontFamily: 'var(--font-mono-stack)', lineHeight: '1.6' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'var(--selection)',
    },
    '.cm-lintRange-error': { textDecoration: 'underline wavy var(--destructive)' },
  });

  let host: HTMLDivElement | undefined = $state();
  let view: EditorView | undefined = $state();

  onMount(() => {
    if (!host) return;
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          json(),
          linter(jsonParseLinter(), { delay: 250 }),
          history(),
          bracketMatching(),
          indentOnInput(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': ariaLabel,
            spellcheck: 'false',
            autocapitalize: 'off',
          }),
          editorTheme,
          syntaxHighlighting(highlight),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) value = update.view.state.doc.toString();
          }),
        ],
      }),
    });
    return () => {
      view?.destroy();
      view = undefined;
    };
  });

  // 外部改写草稿（例如从网关值回填）时同步进编辑器；内容相同则跳过，避免破坏光标。
  $effect(() => {
    const current = view;
    const next = value;
    if (!current) return;
    if (next !== current.state.doc.toString()) {
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: next } });
    }
  });
</script>

<div
  class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/15 [&_.cm-editor]:min-h-[var(--cm-min-height)]"
  style={`--cm-min-height: ${minHeight}`}
>
  <div bind:this={host}></div>
</div>
