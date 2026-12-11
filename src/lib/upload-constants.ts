/** One 4 MB part stays under Vercel's 4.5 MB function body limit. */
export const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;

/** 50 parts of 4 MB make the 200 MB upload cap. */
export const UPLOAD_MAX_CHUNKS = 50;

export const UPLOAD_MAX_BYTES = UPLOAD_CHUNK_BYTES * UPLOAD_MAX_CHUNKS;

export const UPLOAD_MAX_LABEL = "200 MB";
