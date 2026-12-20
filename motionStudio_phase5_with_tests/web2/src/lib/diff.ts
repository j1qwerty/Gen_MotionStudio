export type DiffLine = {
  type: "same" | "add" | "del";
  text: string;
  oldNum?: number;
  newNum?: number;
};

/** Compact LCS line diff for code & prompt comparisons. */
export function diffLines(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split(/\r?\n/);
  const b = afterText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard huge diffs with a simple prefix/suffix fallback
  if (m * n > 90000) {
    const out: DiffLine[] = [];
    const max = Math.max(m, n);
    for (let i = 0; i < max; i++) {
      if (a[i] === b[i]) {
        out.push({ type: "same", text: a[i], oldNum: i + 1, newNum: i + 1 });
      } else {
        if (i < m) out.push({ type: "del", text: a[i], oldNum: i + 1 });
        if (i < n) out.push({ type: "add", text: b[i], newNum: i + 1 });
      }
    }
    return out;
  }

  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "same", text: a[i], oldNum: i + 1, newNum: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "del", text: a[i], oldNum: i + 1 });
      i++;
    } else {
      result.push({ type: "add", text: b[j], newNum: j + 1 });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: "del", text: a[i], oldNum: i + 1 });
    i++;
  }
  while (j < n) {
    result.push({ type: "add", text: b[j], newNum: j + 1 });
    j++;
  }
  return result;
}
