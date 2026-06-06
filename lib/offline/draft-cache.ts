"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export interface PendingRecording {
  id: string;
  blob: Blob;
  mimeType: string;
  topicName: string;
  createdAt: number;
}

interface S2PDB extends DBSchema {
  pending: { key: string; value: PendingRecording };
}

let dbPromise: Promise<IDBPDatabase<S2PDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<S2PDB>("speak-to-post", 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("pending")) {
          db.createObjectStore("pending", { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

/** Persist a recording captured while offline. Returns its id. */
export async function savePendingRecording(input: {
  blob: Blob;
  mimeType: string;
  topicName: string;
}): Promise<string> {
  const id = `pr_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const db = await getDb();
  await db.put("pending", {
    id,
    createdAt: Date.now(),
    blob: input.blob,
    mimeType: input.mimeType,
    topicName: input.topicName,
  });
  return id;
}

export async function listPendingRecordings(): Promise<PendingRecording[]> {
  const db = await getDb();
  const all = await db.getAll("pending");
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removePendingRecording(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("pending", id);
}
