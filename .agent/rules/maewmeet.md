# กติกา maewmeet (ย่อ — ต้นฉบับอยู่ที่ AGENTS.md · มาตรฐานทีม v2)

อ่าน `AGENTS.md` ที่ root ก่อนทำอะไร (แล้วต่อที่ `CLAUDE.md`, `.agents/MODEL_ROUTING.md`, `docs/team/PROCESS.md` และ `docs/team/HANDOFF.md`) · คุยกับ boss เป็นภาษาไทย

4 กฎที่ห้ามพลาด:
1. ห้าม push เข้า `main` · ห้าม merge PR เอง · ห้ามสร้าง tag/release — ทำบน branch แยกแล้วเปิด PR แล้วหยุด
2. commit ต้องใช้อีเมล `309017158+ieatbaozi-stack@users.noreply.github.com` เท่านั้น (ไม่งั้น Vercel ไม่ deploy) และ `user.name` = ชื่อบทบาท
3. ห้าม log/commit ความลับ (PIN/token/hash/VAPID private key) และห้ามเขียนรายละเอียดช่องโหว่ที่ยังไม่แก้ลง public repo (`security` เป็น STRICT Read-Only)
4. วิ่งผลัดทีละ 1 Harness (Crash-Safe Micro-Commits ต่อ Task) · เมื่อรับไม้ต่อต้องทำ 4-Step Takeover Protocol ก่อนแตะโค้ดเสมอ
