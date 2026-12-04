export interface ICommand {
  readonly name: string;
  execute(): void;
  undo(): void;
}

/**
 * Command pattern Undo/Redo history manager capped at maxDepth (default 50).
 */
export class CommandManager {
  readonly #maxDepth: number;
  readonly #undoStack: ICommand[] = [];
  readonly #redoStack: ICommand[] = [];
  #onChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;

  constructor(maxDepth: number = 50, onChange?: (state: { canUndo: boolean; canRedo: boolean }) => void) {
    this.#maxDepth = Math.max(1, maxDepth);
    this.#onChange = onChange;
  }

  get canUndo(): boolean {
    return this.#undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.#redoStack.length > 0;
  }

  get undoDepth(): number {
    return this.#undoStack.length;
  }

  get redoDepth(): number {
    return this.#redoStack.length;
  }

  execute(command: ICommand): void {
    command.execute();
    this.#undoStack.push(command);
    if (this.#undoStack.length > this.#maxDepth) {
      this.#undoStack.shift();
    }
    this.#redoStack.length = 0;
    this.#notify();
  }

  undo(): boolean {
    const cmd = this.#undoStack.pop();
    if (!cmd) return false;
    cmd.undo();
    this.#redoStack.push(cmd);
    this.#notify();
    return true;
  }

  redo(): boolean {
    const cmd = this.#redoStack.pop();
    if (!cmd) return false;
    cmd.execute();
    this.#undoStack.push(cmd);
    this.#notify();
    return true;
  }

  clear(): void {
    this.#undoStack.length = 0;
    this.#redoStack.length = 0;
    this.#notify();
  }

  #notify(): void {
    this.#onChange?.({ canUndo: this.canUndo, canRedo: this.canRedo });
  }
}
