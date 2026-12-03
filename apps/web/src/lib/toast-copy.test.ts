import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const normalize = (text: string) => text.trim().replace(/[.!]+$/, "");

describe("toast copy", () => {
  // A toast shows its title above its description, so the same sentence
  // in both reads twice ("타임블록을 삭제했어요" shown two times).
  it("never repeats the title as the description", () => {
    const repeats: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/title:\s*"([^"]+)",\s*description:\s*"([^"]+)"/g)) {
        if (normalize(m[1]!) === normalize(m[2]!)) {
          repeats.push(`${relative(SRC, file)}: ${m[1]}`);
        }
      }
    }
    expect(repeats).toEqual([]);
  });
});
