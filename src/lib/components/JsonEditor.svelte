<script lang="ts">
  import { onMount } from 'svelte';
  import type { Extension } from '@codemirror/state';
  import type { EditorView } from '@codemirror/view';

  let {
    value = $bindable(''),
    ariaLabel = '',
    minHeight = '148px',
  }: { value?: string; ariaLabel?: string; minHeight?: string } = $props();

  let host: HTMLDivElement | undefined = $state();
  let view: EditorView | undefined = $state();
  let failed = $state(false);

  onMount(() => {
    let disposed = false;

    void (async () => {
      try {
        // CodeMirror 整包走动态 import：不在首屏主块里，进编辑器后再加载。
        const [
          { EditorState },
          { EditorView, keymap },
          { json, jsonParseLinter },
          { linter },
          { HighlightStyle, bracketMatching, indentOnInput, syntaxHighlighting },
          { defaultKeymap, history, historyKeymap, indentWithTab },
          { tags },
        ] = await Promise.all([
          import('@codemirror/state'),
          import('@codemirror/view'),
          import('@codemirror/lang-json'),
          import('@codemirror/lint'),
          import('@codemirror/language'),
          import('@codemirror/commands'),
          import('@lezer/highlight'),
        ]);
        if (disposed || !host) return;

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

        const extensions: Extension[] = [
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
        ];

        view = new EditorView({
          parent: host,
          state: EditorState.create({ doc: value, extensions }),
        });
      } catch {
        failed = true;
      }
    })();

    return () => {
      disposed = true;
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

{#if failed}
  <textarea
    class="min-h-[var(--cm-min-height)] w-full resize-y rounded-[8px] border border-code-border bg-code-bg px-2.5 py-2 font-mono text-[12.5px] leading-[1.6] outline-none focus:border-ring"
    style={`--cm-min-height: ${minHeight}`}
    aria-label={ariaLabel}
    spellcheck="false"
    autocomplete="off"
    bind:value
  ></textarea>
{:else}
  <div
    class="overflow-hidden rounded-[8px] border border-code-border bg-code-bg transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/15 [&_.cm-editor]:min-h-[var(--cm-min-height)]"
    style={`--cm-min-height: ${minHeight}`}
  >
    <div bind:this={host}></div>
  </div>
{/if}
