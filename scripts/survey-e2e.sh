#!/bin/bash
# Survey results e2e: runs the robotics Worker with `wrangler dev` on a LOCAL, throwaway D1 (a copy of
# wrangler.jsonc without "remote": true, so the real survey database is never touched), starting from
# the table as it was before the test column existed, then checks the counts, the click-through lists,
# marking tests and the CSV. wrangler dev runs in its own process group, killed whole at the end.   Usage: scripts/survey-e2e.sh [port]   (default 8219)
set -u
cd "$(dirname "$0")/.."
PORT=${1:-8219}; B="http://127.0.0.1:$PORT"; K=localtest
CFG=.survey-test.jsonc; STATE=$(mktemp -d)
grep -v '"remote": true' wrangler.jsonc | sed 's/"database_id": \(".*"\),/"database_id": \1/' > "$CFG"
cleanup() { [ -n "${DEV:-}" ] && kill -- -"$DEV" 2>/dev/null; rm -f "$CFG"; rm -rf "$STATE"; }
trap cleanup EXIT
# The Workers runtime gzips the survey's text answers (they say Content-Encoding: gzip), so read them as a browser does.
curl() { command curl --compressed "$@"; }
fail=0; ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; fail=1; }
has() { echo "$1" | grep -q -- "$2" && ok "$3" || bad "$3"; }
hasnt() { echo "$1" | grep -q -- "$2" && bad "$3" || ok "$3"; }

# The tables as the survey first made them (no test column), with one response already in.
npx -y wrangler@4 d1 execute mlk-parent-survey --local -c "$CFG" --persist-to "$STATE" --command \
  "CREATE TABLE responses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, answers TEXT NOT NULL);
   INSERT INTO responses (day, answers) VALUES ('2026-12-01', '{\"q4\":\"2\",\"q5\":\"Ideal — my child got plenty of hands-on help and attention\"}');
   CREATE TABLE contacts (email TEXT PRIMARY KEY, name TEXT NOT NULL) WITHOUT ROWID;" > /dev/null || { echo "FAIL d1 setup"; exit 1; }

setsid npx -y wrangler@4 dev -c "$CFG" --persist-to "$STATE" --ip 127.0.0.1 --port "$PORT" --var "SURVEY_RESULTS_KEY:$K" > "$STATE/dev.log" 2>&1 &
DEV=$!
curl -s -o /dev/null "$B/" && { echo "FAIL port $PORT already in use"; exit 1; }
for i in $(seq 1 60); do curl -s -o /dev/null "$B/survey" && break; sleep 1; done
curl -s "$B/survey" | grep -q 'Section 4: Summer 2027' && ok "form page" || { bad "form page"; tail -20 "$STATE/dev.log"; exit 1; }

FORM=$(curl -s "$B/survey")
hasnt "$FORM" 'name="q1"' "question 1 (day of the week) is gone"; hasnt "$FORM" 'q1_days' "its days follow-up is gone"
hasnt "$FORM" 'name="q4_comment"\|name="q3"\|q3_comment' "pickup question (and its comment) is gone"
hasnt "$FORM" 'Schedule &amp; Logistics' "its section is gone"
has "$FORM" 'Section 1: Learning Environment' "sections renumbered from 1"
has "$FORM" '<legend id="q4-label">1. How did you feel about the physical' "classroom question is now 1"
has "$FORM" '<legend id="q2-label">4. How did the class start time' "start time is now 4, last of section 1"
has "$FORM" 'Section 2: Curriculum' "curriculum is section 2"
has "$FORM" '<legend id="q17-label">15. Which summer camp themes would your child' "question 15 says summer camp themes"
has "$FORM" '<legend>Want early-bird' "early-bird sign-up has no number"
has "$FORM" 'aria-labelledby="q8-label"' "text boxes are named by their question"
hasnt "$FORM" 'Intro to Robotics' "robotics option is More Robotics, not Intro"
has "$FORM" '<legend id="q15-label">13. What area(s) of town are most convenient for a camp location? (Select all that apply)' "question 13 reworded"
has "$FORM" '<meta name="description"' "meta description"
hasnt "$FORM" 'name="robots"' "the form may be listed by search engines"
H=$(curl -s -D - -o /dev/null "$B/survey" | tr -d '\r')
echo "$H" | grep -qi '^x-robots-tag' && bad "form has x-robots-tag" || ok "form has no x-robots-tag"
echo "$H" | grep -qi '^cache-control: no-store, no-transform' && ok "no-transform (Cloudflare adds no script)" || bad "no-transform"
H=$(curl -s -D - -o /dev/null "$B/survey/results" | tr -d '\r')
echo "$H" | grep -qi '^x-robots-tag: noindex' && ok "results page stays unlisted" || bad "results x-robots-tag"
curl -s "$B/survey/results" | grep -q 'name="robots" content="noindex"' && ok "results page meta noindex" || bad "results meta"
t=$(curl -s -o /dev/null -w '%{http_code} %{size_download}' "$B/img/mlk-lockup-340.webp"); [[ "$t" == "200 "* ]] && ok "small logo served ($t)" || bad "small logo ($t)"
t=$(curl -s -o /dev/null -w '%{http_code}' "$B/img/mlk-lockup-680.webp"); [ "$t" = 200 ] && ok "2x logo served" || bad "2x logo ($t)"
has "$FORM" '<span class="t">CSI &amp; Cybersleuths (fingerprints' "option text in its own span (wraps beside the box)"
for t in 'More Robotics' 'Advanced Mechatronics' 'Creative Electronics' 'Basic Engineering' 'Things That Fly!' '3D Design &amp; Printing' 'Intro to AI' 'CSI &amp; Cybersleuths'; do
  has "$FORM" "<span class=\"t\">$t (" "camp themes list the program: $t"
done
has "$FORM" 'name="q17_mix" value="A blend: STEM with art and design mixed in (STEAM)"' "STEM/STEAM/art mix follow-up"
IDEAL='Ideal — my child got plenty of hands-on help and attention'
CROWD='Too crowded — my child had to wait too long for help or parts'
post() { curl -s -o /dev/null -w '%{http_code}' "$B/survey/submit" "$@"; }
# #2 real; #3 test words in a comment; #4 real answers, test words only in the early-bird name; then a real name alone.
[ "$(post --data-urlencode q4=1 --data-urlencode "q5=$IDEAL" --data-urlencode 'q8=The <b>line follower</b>')" = 200 ] && ok "submit #2" || bad "submit #2"
[ "$(post --data-urlencode q4=1 --data-urlencode "q5=$CROWD" --data-urlencode 'q10=just a Test, TEST,  test here')" = 200 ] && ok "submit #3" || bad "submit #3"
[ "$(post --data-urlencode q4=5 --data-urlencode "q5=$IDEAL" --data-urlencode 'contact_name=Test Test Test' --data-urlencode 'contact_email=t@example.com')" = 200 ] && ok "submit #4" || bad "submit #4"
post --data-urlencode 'contact_name=Pat Real' --data-urlencode 'contact_email=pat@example.com' > /dev/null

R=$(curl -s "$B/survey/results?key=$K")
has "$R" '<b>4</b> responses counted' "old row kept after the test column is added: 4 counted"
has "$R" '2 entries look like a test' "flag: the comment and the early-bird name"
has "$R" 'Average 2.3 of 5 from 4 answers' "q4 average over all four (2,1,1,5)"
has "$R" 'responses?key=localtest&amp;q=q4&amp;v=1">2</a>' "q4 = 1 count is a link (2)"
has "$R" 'Early-bird list (2)' "early-bird list has 2"
has "$R" '&lt;b&gt;line follower&lt;/b&gt; <a class="see"' "written answer escaped, links to its survey"
hasnt "$R" 'marked as a test' "nothing marked yet"

L=$(curl -s "$B/survey/results/responses?key=$K&q=q4&v=1")
has "$L" 'answered “1 (Needs improvement)” to 1.' "list says which answer"
has "$L" 'id="r2"' "q4 = 1 lists #2"; has "$L" 'id="r3"' "q4 = 1 lists #3"; hasnt "$L" 'id="r4"' "q4 = 1 leaves out #4"
has "$L" "$CROWD" "a listed survey shows its other answers (q5)"
has "$L" '<tr class="hl"><th>1.' "the clicked question is picked out"
has "$L" 'name="back" value="/survey/results/responses?key=localtest&amp;q=q4&amp;v=1#r3"' "button comes back to the same survey (#r3)"
F=$(curl -s "$B/survey/results/responses?key=$K&show=flagged")
has "$F" 'id="r3"' "flagged list has #3"; hasnt "$F" 'id="r2"' "flagged list leaves out #2"
has "$F" 't@example.com' "flagged list has the test early-bird name"

loc=$(curl -s -D - -o /dev/null "$B/survey/results/mark" --data-urlencode "key=$K" \
  --data-urlencode id=3 --data-urlencode test=1 --data-urlencode "back=/survey/results/responses?key=$K&q=q4&v=1" | tr -d '\r' | grep -i '^location:')
[[ "$loc" == *"/survey/results/responses?key=$K&q=q4&v=1" ]] && ok "mark #3: back to the same list" || bad "mark #3 ($loc)"
c=$(curl -s -o /dev/null -w '%{http_code}' "$B/survey/results/mark" --data-urlencode key=wrong --data-urlencode id=2 --data-urlencode test=1)
[ "$c" = 403 ] && ok "mark with a wrong key: 403" || bad "wrong key mark ($c)"
loc=$(curl -s -o /dev/null -w '%{redirect_url}' "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode id=99 --data-urlencode test=1 --data-urlencode 'back=https://evil.example/')
[[ "$loc" == "$B/survey/results?key=$K" ]] && ok "back to another site refused" || bad "open redirect ($loc)"
curl -s -o /dev/null "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode email=t@example.com --data-urlencode test=1

R=$(curl -s "$B/survey/results?key=$K")
has "$R" '<b>3</b> responses counted' "#3 marked: 3 counted"
has "$R" '1 response marked as a test is kept but not counted' "says one is marked"
has "$R" 'Average 2.7 of 5 from 3 answers' "average without #3 (2,1,5)"
has "$R" 'responses?key=localtest&amp;q=q4&amp;v=1">1</a>' "q4 = 1 count now 1"
hasnt "$R" 'look like a test' "no flags left"
has "$R" 'Early-bird list (1)' "test name off the list"
has "$R" 'Marked as a test, kept but not on the list (1)' "test name kept below"
L=$(curl -s "$B/survey/results/responses?key=$K&q=q4&v=1")
has "$L" '1 response counted, 1 marked as a test (further down)' "list splits counted and test"
has "$L" 'TEST: not counted' "test badge"; has "$L" '>Not a test</button>' "unmark button"
T=$(curl -s "$B/survey/results/responses?key=$K&show=test")
has "$T" 'id="r3"' "test list has #3"; hasnt "$T" 'id="r2"' "test list only tests"

CSV=$(curl -s "$B/survey/results.csv?key=$K")
[ "$(echo "$CSV" | grep -c '^"[0-9]')" = 4 ] && ok "csv keeps all 4 rows" || bad "csv rows"
has "$CSV" '^"3","[0-9-]*","yes",""' "csv: #3 Test = yes"
has "$CSV" '"Test (not counted)","Looks like a test"' "csv test columns"
hasnt "$CSV" 'example.com' "csv has no contacts"

curl -s -o /dev/null "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode id=3 --data-urlencode test=0
R=$(curl -s "$B/survey/results?key=$K")
has "$R" '<b>4</b> responses counted' "unmarked: 4 counted again"
has "$R" '1 entry looks like a test' "#3 flagged again after unmarking"
c=$(curl -s -o /dev/null -w '%{http_code}' "$B/survey/results/responses?key=nope"); [ "$c" = 403 ] && ok "list needs the key" || bad "list key ($c)"
# ---- security headers, on every kind of answer ----
hdrs() { curl -s -D - -o /dev/null "$@" | tr -d '\r'; }
for u in "/survey" "/survey/results" "/survey/results?key=$K" "/survey/results/responses?key=$K" "/survey/results.csv?key=$K" "/survey/nope"; do
  H=$(hdrs "$B$u")
  echo "$H" | grep -qi "^content-security-policy: default-src 'none'; img-src 'self'; connect-src 'self'; style-src 'sha256-" &&
  echo "$H" | grep -qi "frame-ancestors 'none'" && echo "$H" | grep -qi '^x-frame-options: DENY' &&
  echo "$H" | grep -qi '^referrer-policy: no-referrer' && echo "$H" | grep -qi '^permissions-policy: camera=()' &&
  echo "$H" | grep -qi '^x-content-type-options: nosniff' && ok "security headers on $u" || bad "security headers on $u"
done
H=$(hdrs "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode id=2 --data-urlencode test=0)
echo "$H" | grep -qi '^x-frame-options: DENY' && ok "security headers on the mark redirect" || bad "headers on mark"
for u in "/survey" "/survey/results?key=$K"; do
  CSP=$(hdrs "$B$u" | grep -i '^content-security-policy:')
  SH=$(curl -s "$B$u" | python3 scripts/survey-style-hash.py)
  echo "$CSP" | grep -qF "$SH" && ok "the CSP lets $u's own style sheet run ($SH)" || bad "style hash $u ($SH not in CSP)"
done
for u in "/survey" "/survey/results?key=$K" "/survey/results/responses?key=$K"; do
  P=$(curl -s "$B$u")
  echo "$P" | grep -q 'style="\|<script' && bad "$u has an inline style or script" || ok "$u: no inline style or script"
done

# ---- answers written to attack whoever reads the results ----
post --data-urlencode 'q8=<script>alert(1)</script>' --data-urlencode 'q10="><img src=x onerror=alert(2)>' \
  --data-urlencode "q11==HYPERLINK(\"http://evil.example\",\"click\")" --data-urlencode 'q15=Other:' \
  --data-urlencode "q15_other=' onmouseover=alert(3) x='" --data-urlencode 'q7_grade=@SUM(1+1)' \
  --data-urlencode 'contact_name=<svg onload=alert(4)> test test test' --data-urlencode 'contact_email=x@y.example"><b>bold' > /dev/null
for u in "/survey/results?key=$K" "/survey/results/responses?key=$K" "/survey/results/responses?key=$K&show=flagged"; do
  P=$(curl -s "$B$u")
  echo "$P" | grep -q '<script>alert\|<img src=x\|<svg onload\|<b>bold' && bad "raw markup from an answer on $u" || ok "no raw markup from answers on $u"
done
P=$(curl -s "$B/survey/results?key=$K")
has "$P" '&lt;script&gt;alert(1)&lt;/script&gt;' "a script answer shows as text"
has "$P" '&quot;&gt;&lt;img src=x onerror=alert(2)&gt;' "an attribute-breaking answer shows as text"
has "$P" '&#39; onmouseover=alert(3) x=&#39;' "an Other: answer is escaped"
P=$(curl -s "$B/survey/results?key=$K#early")
has "$P" '&lt;svg onload=alert(4)&gt;' "an early-bird name is escaped"
has "$P" 'x@y.example&quot;&gt;&lt;b&gt;bold' "an early-bird email is escaped (in the list and the mark button)"
P=$(curl -s "$B/survey/results/responses?key=$K&q=q4&v=%3Cscript%3Ealert(5)%3C/script%3E")
echo "$P" | grep -q '<script>alert(5)' && bad "the address's answer is not escaped" || ok "an answer in the address is escaped"
P=$(curl -s "$B/survey/results/responses?key=%22%3E%3Cscript%3Ealert(6)%3C/script%3E")
echo "$P" | grep -q '<script>alert(6)' && bad "a key in the address is not escaped" || ok "a wrong key in the address is never echoed"
CSV=$(curl -s "$B/survey/results.csv?key=$K")
has "$CSV" "\"'=HYPERLINK(\"\"http://evil.example\"\",\"\"click\"\")\"" "csv: a formula answer starts with ' (not run by Excel)"
has "$CSV" "\"'@SUM(1+1)\"" "csv: an @ answer starts with '"
c=$(curl -s -o /dev/null -w '%{http_code}' "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode id=2 --data-urlencode test=1 --data-urlencode $'back=/survey/results\r\nSet-Cookie: x=1')
[ "$c" != 303 ] || [ -z "$(hdrs "$B/survey/results/mark" --data-urlencode "key=$K" --data-urlencode id=2 --data-urlencode test=0 --data-urlencode $'back=/survey/results\r\nSet-Cookie: x=1' | grep -i '^set-cookie')" ] && ok "no header injection through back" || bad "header injection"
H=$(curl -s -D - -o /dev/null -H 'accept-encoding: gzip' "$B/survey" | tr -d '\r')
echo "$H" | grep -qi '^content-encoding: gzip' && ok "form page sent gzipped" || bad "no gzip"
curl -s --compressed "$B/survey" | grep -q 'Section 4: Summer 2027' && ok "gzipped page reads back whole" || bad "gzip body"
curl -s --compressed "$B/survey/results.csv?key=$K" | grep -q '"Test (not counted)"' && ok "gzipped csv reads back" || bad "gzip csv"
# An answer saved under a camp theme's old name is counted under its new name.
node --input-type=module -e "
const { ITEMS } = await import('$PWD/worker/survey-questions.js');
const q = ITEMS.find((i) => i.id === 'q17');
for (const [was, now] of Object.entries(q.renamed)) if (!q.options.includes(now)) { console.log('FAIL renamed to a missing option: ' + now); process.exit(1); }
console.log('ok   every renamed camp theme points at a current option');
" || fail=1
grep -q 'answers = renameOld(JSON.parse' worker/survey.js && ok "saved answers pass through renameOld" || bad "renameOld not used"
exit $fail
