// Parse only a few unambiguous lines. The original text never leaves the editor.
export function fromResume(text: string, current: Record<string, string>) {
  const lines = text.slice(0, 30000).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const contact = lines.slice(0, 12).join("\n");
  const firstLine = (lines[0] ?? "").split(/\s*[|•]\s*/)[0].split(/\s+/);
  const found: Record<string, string> = {};
  const add = (key: string, value?: string) => {
    if (!current[key]?.trim() && value && value.length <= 300) found[key] = value;
  };
  if (firstLine.length === 2 && firstLine.every(part => /^\p{L}[\p{L}’'.-]*$/u.test(part)) &&
    !/resume|curriculum|developer|engineer|intern|student|designer|analyst|university|college|education|experience|contact|profile/i.test(firstLine.join(" "))) {
    add("first", firstLine[0]);
    add("last", firstLine[1]);
  }
  add("email", contact.match(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]);
  add("phone", contact.match(/(?:^|[^\d])((?:\+?1[ .-]?)?\(?[2-9]\d{2}\)?[ .-]?\d{3}[ .-]?\d{4})(?!\d)/m)?.[1]);
  for (const [key, pattern] of [
    ["linkedin", /(?:^|[\s|•(])(?:https?:\/\/)?(?:www\.)?(linkedin\.com\/in\/[a-z\d_%.-]+)/im],
    ["github", /(?:^|[\s|•(])(?:https?:\/\/)?(?:www\.)?(github\.com\/[a-z\d-]+)(?=\/?(?:[\s|•)]|$))/im],
  ] as const) {
    const path = contact.match(pattern)?.[1];
    if (path) add(key, "https://" + path.replace(/\.$/, ""));
  }
  add("year", text.match(/(?:expected graduation|graduat(?:ing|ion))\s*:?\s*(?:[a-z]+\s+)?(20\d{2})\b/i)?.[1]);
  const college = lines.find(line => /\b(university|college|institute of technology)\b/i.test(line) && line.length < 95 && !/[@/:]/.test(line));
  if (college) add("school", college.split(/\s*[|•\t]\s*/)[0].trim());
  return found;
}
