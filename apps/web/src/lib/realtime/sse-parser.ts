/**
 * Incremental parser for the part of Server-Sent Events the API writes: `data:`
 * lines closed by a blank line. `id:`, `event:` and `: ping` comments are
 * skipped. A chunk may end anywhere, including in the middle of a line.
 */
export function createSseParser(onData: (data: string) => void): { push(chunk: string): void } {
  let pending = '';
  let data: string[] = [];

  return {
    push(chunk) {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop() ?? '';

      for (const raw of lines) {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        if (line === '') {
          if (data.length > 0) onData(data.join('\n'));
          data = [];
        } else if (line.startsWith('data:')) {
          data.push(line.slice(line.startsWith('data: ') ? 'data: '.length : 'data:'.length));
        }
      }
    },
  };
}
