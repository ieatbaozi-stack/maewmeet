# QA — Dependabot auto-merge (branch fix/deps-ws-minimatch, main..HEAD)

Verdict: **ผ่านแบบมีข้อสังเกต** (ไม่มี Blocker · แก้ 1 ข้อเล็กแล้ว)

## ข้อพบ
- 🟡 (M1 แก้โดย ops `ea84cd0`; qa แค่ลบบรรทัด `--disable-auto` ที่ซ้ำ) `docs/OPERATIONS.md` บอกว่า workflow ปิด auto-merge เมื่อ PR กลายเป็น major แต่ workflow เดิมไม่ได้ทำ → ปัจจุบันขั้น major มี `gh pr merge --disable-auto "$PR_URL" || true` บรรทัดเดียว
- 🟢 Vercel deploy จาก commit bot และการที่ `GITHUB_TOKEN` merge ไม่ trigger `ci` บน main ตรวจในเครื่องไม่ได้ (เอกสารระบุให้ยืนยันหลัง bot PR แรก)
- 🟢 ตรวจ `update-type` ของ PR แบบ group ไม่ได้ในเครื่อง · ถ้าค่าว่างจะตกเข้าสาขา "ไม่ merge เอง" (fail-safe)

## ผลตรวจตามหัวข้อ
1. Contract A1–A4, T1–T2, D1–D2 ครบ · `git diff 58a80ea..HEAD -- src package.json package-lock.json` ว่าง (ws/minimatch ไม่ถูกเปลี่ยนเพิ่ม) · ไม่แตะ src/ruleset
2. `npx @action-validator/cli` workflow → exit 0 (ก่อนและหลังแก้) · dependabot.yml อ่านเทียบเอกสาร: schema ถูก (limit 0 + groups applies-to security-updates) · SHA `25dd0e3…` ตรงแท็ก v3.1.0 (gh api) · if ครอบ patch/minor vs ที่เหลือ (major/ว่าง) แบบ complement
3. T1: เปลี่ยน SKELETON_MIN_MS 250→100 + build → `r6e-loading -g R15a mobile-390` **ล้ม** · คืนค่า (`git checkout`) + build → `--repeat-each=5` **5 passed** · ไม่ commit ไฟล์แอป (status สะอาด)
4. `npx tsc --noEmit` ผ่าน · `npx eslint .` ไม่มี error · `npm run build` ผ่าน · vitest: 191 ไฟล์ผ่าน, 2 ล้มตามที่ทราบ (health.test.ts Node 26 + ไฟล์ free-time/Python) · 6739 passed
5. เอกสาร: ข้อยกเว้นข้อ 10 ใน CLAUDE.md/AGENTS.md/PROCESS.md สอดคล้อง · gh: allow_auto_merge=true, delete_branch_on_merge=true, repo public · ไม่มีค่าลับ · ทุก commit ผู้เขียน role + noreply, trailer Opus 5.5

## ตรวจไม่ได้
e2e ทั้งชุดบน CI (รันเฉพาะ R15a mobile-390) · พฤติกรรมจริงของ bot PR แรก
