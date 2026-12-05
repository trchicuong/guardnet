export interface PatternEntry {
  pattern: string;
  tag: string;
  weight: number;
}

export interface PatternMatch {
  pattern: string;
  tag: string;
  weight: number;
  index: number;
}

interface TrieNode {
  children: Map<string, number>;
  fail: number;
  outputs: PatternEntry[];
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
}

/**
 * Single-pass O(N + Z) multi-pattern Aho-Corasick automaton.
 * Never constructs RegExp instances, avoiding ReDoS and metacharacter crashes.
 */
export class AhoCorasick {
  private readonly nodes: TrieNode[] = [{ children: new Map(), fail: 0, outputs: [] }];

  constructor(entries: PatternEntry[]) {
    for (const entry of entries) {
      if (!entry.pattern) continue;
      let state = 0;
      for (let i = 0; i < entry.pattern.length; i++) {
        const ch = entry.pattern[i]!;
        let next = this.nodes[state]!.children.get(ch);
        if (next === undefined) {
          next = this.nodes.length;
          this.nodes.push({ children: new Map(), fail: 0, outputs: [] });
          this.nodes[state]!.children.set(ch, next);
        }
        state = next;
      }
      this.nodes[state]!.outputs.push(entry);
    }

    // Build failure links via BFS
    const queue: number[] = [];
    for (const next of this.nodes[0]!.children.values()) {
      this.nodes[next]!.fail = 0;
      queue.push(next);
    }

    let head = 0;
    while (head < queue.length) {
      const current = queue[head++]!;
      const currentNode = this.nodes[current]!;
      for (const [ch, child] of currentNode.children.entries()) {
        queue.push(child);
        let fallback = currentNode.fail;
        while (fallback !== 0 && !this.nodes[fallback]!.children.has(ch)) {
          fallback = this.nodes[fallback]!.fail;
        }
        const failTarget = this.nodes[fallback]!.children.get(ch) ?? 0;
        const childNode = this.nodes[child]!;
        childNode.fail = failTarget;
        if (this.nodes[failTarget]!.outputs.length > 0) {
          childNode.outputs = childNode.outputs.concat(this.nodes[failTarget]!.outputs);
        }
      }
    }
  }

  search(text: string, options: { wordBoundary?: boolean } = {}): PatternMatch[] {
    if (!text) return [];
    const wordBoundary = options.wordBoundary ?? true;
    const matches: PatternMatch[] = [];

    let state = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      while (state !== 0 && !this.nodes[state]!.children.has(ch)) {
        state = this.nodes[state]!.fail;
      }
      state = this.nodes[state]!.children.get(ch) ?? 0;

      const outputs = this.nodes[state]!.outputs;
      if (outputs.length > 0) {
        for (const entry of outputs) {
          const start = i - entry.pattern.length + 1;
          if (wordBoundary) {
            const before = start > 0 ? text[start - 1] : undefined;
            const after = i + 1 < text.length ? text[i + 1] : undefined;
            if (isWordChar(before) || isWordChar(after)) {
              continue;
            }
          }
          matches.push({
            pattern: entry.pattern,
            tag: entry.tag,
            weight: entry.weight,
            index: start,
          });
        }
      }
    }

    return matches;
  }
}
