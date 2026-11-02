# Practice Photo Upload via iOS Shortcut

Say "Hey Siri, <shortcut name>", snap a photo of your finished exercise set, and the server analyzes it with AI. Results appear on the **Practice** page of the website and are read back by the shortcut.

## 1. Server setup

1. Pick a secret token and put it in `backend/.env` (or the backend container environment):

   ```bash
   UPLOAD_API_TOKEN=<output of: openssl rand -hex 24>
   ```

2. An OpenAI key must be available (`OPENAI_API_KEY`, or Settings → daily hero key). The vision model defaults to `gpt-4o`; override with `OPENAI_VISION_MODEL`.
3. Restart the backend. With Docker, pass `UPLOAD_API_TOKEN` and `OPENAI_API_KEY` through `docker-compose.yml` `environment`.
4. Your phone must reach the server over **HTTPS** (e.g. a Cloudflare tunnel or a domain with a certificate). Use that public URL below as `https://YOUR_HOST`.

If `UPLOAD_API_TOKEN` is unset the endpoint returns `503`; a wrong token returns `401`.

## 2. API

`POST /api/practice-submissions` (multipart form, header `Authorization: Bearer <token>`)

| Field | Required | Notes |
|-------|----------|-------|
| `image` | yes | JPEG, PNG, or WebP, up to 12 MB. **HEIC is rejected**, so convert in the shortcut. |
| `nickname` | no | Who did the exercises. |
| `language` | no | Language for the feedback, e.g. `Chinese`. Defaults to the language of the exercises. |

The request waits for the analysis (usually 10 to 30 seconds) and returns:

```json
{
  "id": 3,
  "status": "done",
  "summary": "8 of 10 correct. Verb conjugation needs work.",
  "error": "",
  "image_url": "/api/practice-submissions/3/image",
  "analysis": {
    "subject": "Japanese grammar",
    "total_questions": 10,
    "correct_count": 8,
    "score_percent": 80,
    "mistakes": [{"question": "...", "student_answer": "...", "correct_answer": "...", "explanation": "..."}],
    "weak_points": ["te-form"],
    "suggestions": ["Review verb groups"]
  }
}
```

`status` is `failed` (with `error` set) when the AI step fails; the photo is still saved. Other endpoints (no token needed, like the rest of the web UI): `GET /api/practice-submissions`, `GET /api/practice-submissions/{id}`, `GET /api/practice-submissions/{id}/image`, `DELETE /api/practice-submissions/{id}`.

Test from a terminal first:

```bash
curl -X POST https://YOUR_HOST/api/practice-submissions \
  -H "Authorization: Bearer $UPLOAD_API_TOKEN" \
  -F image=@exercise.jpg -F nickname=me -F language=Chinese
```

## 3. Build the shortcut

On the iPhone open **Shortcuts → + (new shortcut)** and add these actions in order:

1. **Take Photo**: turn off *Show Camera Preview* if you want it fully hands-free, and set *Count* to 1.
2. **Convert Image**: *Convert Photo to* **JPEG**. This avoids the HEIC rejection.
3. **Get Contents of URL**:
   - URL: `https://YOUR_HOST/api/practice-submissions`
   - Method: **POST**
   - Headers: `Authorization` = `Bearer <your token>`
   - Request Body: **Form**, with fields
     - `image`: type **File**, value = *Converted Image*
     - `nickname`: type Text, your nickname
     - `language`: type Text, e.g. `Chinese`
   - Under *Show More*, you can leave the timeout default; the analysis can take up to ~30 s.
4. **Get Dictionary Value**: key `summary` from *Contents of URL*.
5. **Speak Text** (or **Show Result**): the dictionary value. Use Speak Text for hands-free use.

Name the shortcut with something easy to say, for example **"Check my homework"**. Siri uses the name as the trigger phrase: "Hey Siri, check my homework".

### Optional polish

- Add an **If** on `status` = `failed` before step 4 and **Speak Text** the `error` value instead.
- To read the score too, add **Get Dictionary Value** for `analysis` → `score_percent` and include it in the spoken text.
- Add the shortcut to the Home Screen or Action Button for one-tap use.

## 4. Troubleshooting

| Symptom | Cause |
|---------|-------|
| `401` | Token in the header does not match `UPLOAD_API_TOKEN`. |
| `503` | `UPLOAD_API_TOKEN` not set on the server. |
| `400 image must be JPEG, PNG, or WebP` | The *Convert Image* step is missing, or the form field is not a File. |
| `413` from Nginx | Behind your own proxy, raise `client_max_body_size` (the bundled `frontend/nginx.conf` allows 20 MB). |
| `status: failed`, error mentions API key | No OpenAI key configured on the server. |
