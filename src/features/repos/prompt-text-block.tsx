import { useRef } from 'react';
import { Button } from '../../components/form';
import { useToast } from '../../components/toast';

const toolbarButton =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-border px-4 disabled:opacity-60';

/** Starts a download of `text` as a file, without a link in the page. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * The prompt as plain text in a read-only block (never HTML), with Copy and Download. When the
 * browser refuses the clipboard the text is selected, so Ctrl or Cmd C still works.
 */
export function PromptTextBlock({ text, fileName }: { text: string; fileName: string }) {
  const toast = useToast();
  const block = useRef<HTMLPreElement>(null);

  const selectText = () => {
    const node = block.current;
    if (node === null) return;
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Prompt copied.');
    } catch {
      selectText();
      toast.info('The browser did not allow copying. The text is selected, press Ctrl or Cmd C.');
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" className={toolbarButton} onClick={() => void copy()}>
          Copy
        </Button>
        <Button
          type="button"
          className={toolbarButton}
          onClick={() => {
            download(fileName, text);
          }}
        >
          Download .md
        </Button>
      </div>
      <pre
        ref={block}
        // A block that scrolls must be reachable by keyboard, as the tables are.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label="Recommended review prompt text"
        className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-surface-muted p-3 font-mono text-sm"
      >
        {text}
      </pre>
    </div>
  );
}
