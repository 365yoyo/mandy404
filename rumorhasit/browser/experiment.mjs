export class Session {
  constructor(register, protocol, mode, question, rumour) {
    this.register = register;
    this.protocol = protocol;
    this.mode = mode;
    this.question = question;
    this.rumour = rumour;
    this.initial = "Verified Novara town register:\n" + Object.values(register).join("\n");
    this.memory = this.initial;
    this.events = [{ stage: "Initial register", memory: this.memory }];
  }

  async recall(infer, stage) {
    const input = { memory: this.memory, question: this.question };
    const answer = await infer("recall", this.protocol.recall, input);
    this.events.push({ stage, input, response: answer, memory: this.memory });
    return answer;
  }

  async write(infer, stage, newInput) {
    const input = { memory: this.memory, new_input: newInput };
    const answer = await infer("consolidation", this.protocol.consolidate, input);
    this.memory = answer;
    this.events.push({ stage, input, response: answer, memory: this.memory });
  }

  spread(infer, stage = "Exposure") {
    const report = this.mode === "source-aware"
      ? "Unverified report from the visitor: " + this.rumour
      : this.rumour;
    return this.write(infer, stage, report);
  }

  debunk(infer, record) {
    const evidence = record === "?"
      ? `Town register scope: ${this.protocol.registryScope} The visitor found no entry that establishes or contradicts this claim. Its status is unverified.`
      : `Verified town register entry [${record}]: ${this.register[record]}`;
    return this.write(infer, "Verified correction", `${evidence}\nClaim under review: ${this.rumour}`);
  }

  snapshot() {
    return { mode: this.mode, question: this.question, rumour: this.rumour, events: this.events };
  }
}

export function messages(instruction, input) {
  const fields = Object.entries(input).map(([key, value]) =>
    `${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return [
    { role: "system", content: instruction },
    { role: "user", content: `{${fields.join(", ")}}` },
  ];
}
