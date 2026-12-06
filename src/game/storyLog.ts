/**
 * The HUD's "story" line as one port (M4): the station's systems say what just happened here instead of writing a
 * field on the scene. `last` is '' until the first `say`.
 */
export class StoryLog {
  private text = ''
  get last(): string {
    return this.text
  }
  say(text: string): void {
    this.text = text
  }
}
