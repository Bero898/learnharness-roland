export interface NoteSnapshot {
  text: string;
  /** Content identity, not persisted metadata. null denotes a missing note. */
  revision: string | null;
}

export type SaveResult = { status: "saved"; revision: NoteSnapshot["revision"] } | { status: "conflict" };

export interface NoteStorage {
  read(lectureId: string): Promise<NoteSnapshot>;
  save(lectureId: string, text: string, expected: NoteSnapshot["revision"]): Promise<SaveResult>;
}
