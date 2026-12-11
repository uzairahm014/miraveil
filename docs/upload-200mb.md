# 200 MB uploads

Miraveil accepts files up to **200 MiB** (209,715,200 bytes).

The browser sends 4 MiB chunks because Vercel limits one request body to 4.5 MB.
The storage service requires each multipart part to be at least 5 MB. The server
pairs two 4 MiB requests into one 8 MiB S3 multipart part. A final unpaired 4 MiB
chunk is sent as the last part, where the 5 MB minimum does not apply.

The app never joins the full file in memory. Each completed part goes to the
private bucket named by `S3_BUCKET`. The storage service completes the object.
The authenticated `/api/uploads/:id` route streams the object back and supports
range requests for playback.

A file above 200 MiB is refused before the first request with:

`This file is too large for the upload allowlist.`

Required production variables: `S3_BUCKET`, `AWS_ENDPOINT_URL_S3`,
`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_REGION`.
