// The survey, as data. The form page and the results page are both drawn from this list.
// Types: one (pick one), many (pick any), scale (1-5), short (one line), long (paragraph).
// An option written "Other:" gets a text box beside it.
// sub: true draws the item as a follow-up to the one above it.
// id is the key the answers are saved under and never changes (answers already given keep theirs).
// The numbers shown (questions and sections) are counted below, so taking a question out or moving
// it renumbers the rest. Taken out 2026-12-10: q1 + q1_days (day of the week), q3 + q3_comment
// (pickup); q2 (start time) moved to the end of the learning-environment section.

export const TITLE = 'Maker Lab Kids: Fall Semester After-School Robotics Parent Survey';

export const INTRO =
  'Thank you for trusting Maker Lab Kids with your young engineer this semester! As we wrap up our ' +
  'inaugural after-school robotics session and plan for Spring and Summer 2027, we would love 3–4 ' +
  'minutes of your honest feedback. Your input directly shapes our upcoming schedules, locations, and projects.';

export const SECTIONS = [
  {
    title: 'Learning Environment & Group Dynamics',
    items: [
      { id: 'q4', type: 'scale', label: 'How did you feel about the physical classroom/makerspace environment (space to build, noise level, organization, and equipment)?',
        low: 'Needs improvement', high: 'Great setup' },
      { id: 'q5', type: 'one', label: 'How well did the group size and instructor-to-student ratio support your child?',
        options: ['Ideal — my child got plenty of hands-on help and attention', 'Good overall, though slightly smaller groups would help',
          'Too crowded — my child had to wait too long for help or parts'] },
      { id: 'q6', type: 'one', label: 'Did your child feel comfortable, included, and supported by the instructors and peers?',
        options: ['Yes, consistently', 'Most of the time', 'Sometimes / Had a few rough days', 'No'] },
      { id: 'q2', type: 'one', label: 'How did the class start time and session length feel for your child?',
        options: ['Just right', 'Too early (rushed transition after dismissal/pickup)', 'Too late (child was tired or hungry by the end)',
          'Session felt too short to finish builds', 'Session felt too long'] },
    ],
  },
  {
    title: 'Curriculum, Pacing & Engagement',
    items: [
      { id: 'q7', type: 'one', label: 'How appropriate was the difficulty and pacing of the robotics projects for your child’s age and experience level?',
        options: ['Too easy — they needed more challenge', 'Just right — challenging without being frustrating', 'A bit too fast or advanced'] },
      { id: 'q7_grade', sub: true, type: 'short', label: 'Child’s grade level (optional)' },
      { id: 'q8', type: 'long', label: 'Which projects, tools, or activities did your child talk about most at home?' },
      { id: 'q9', type: 'scale', label: 'How satisfied were you with the communication and updates you received from Maker Lab Kids (weekly recaps, photos, build progress, reminders)?',
        low: 'Wanted much more info', high: 'Just the right amount' },
    ],
  },
  {
    title: 'Overall Semester Takeaways',
    items: [
      { id: 'q10', type: 'long', label: 'What worked really well this semester that we should definitely keep doing?' },
      { id: 'q11', type: 'long', label: 'What didn’t work as well, or what is one thing you would change for next semester?' },
      { id: 'q12', type: 'one', label: 'How likely are you to enroll your child in a Spring Maker Lab Kids program (or recommend us to another family)?',
        options: ['Very likely — sign us up!', 'Somewhat likely, depending on the day/time', 'Unsure / Probably not'] },
    ],
  },
  {
    title: 'Summer 2027 Camp Planning',
    items: [
      { id: 'q13', type: 'one', label: 'Are you interested in week-long Maker Lab Kids STEM & Robotics camps for Summer 2027?',
        options: ['Yes, definitely!', 'Possibly, depending on dates and locations', 'No, we already have summer plans'] },
      { id: 'q14', type: 'many', label: 'Which camp schedule format works best for your family? (Select all that apply)',
        options: ['Morning half-day (e.g., 9:00 AM – 12:00 PM)', 'Afternoon half-day (e.g., 1:00 PM – 4:00 PM)',
          'Full-day camp (e.g., 9:00 AM – 3:00 PM or 4:00 PM)',
          'Optional before-care or after-care (8:00 AM drop-off / 5:00 PM pickup) would be helpful'] },
      { id: 'q15', type: 'many', label: 'What area(s) of town are most convenient for a camp location? (Select all that apply)',
        options: ['Holly Springs', 'Woodstock', 'Canton', 'Towne Lake / Sixes Road area', 'Hickory Flat / East Cherokee', 'Other:'] },
      { id: 'q16', type: 'many', label: 'Which summer months are you most likely to book camps? (Select all that apply)',
        options: ['Late May (right after school lets out)', 'June', 'July', 'Early August (before school starts)'] },
      // One option per Spring 2027 after-school program (the offerings flyer), named as the flyer names it,
      // except robotics: the class just finished Intro to Robotics, so it is More Robotics.
      { id: 'q17', type: 'many', label: 'Which summer camp themes would your child be most excited about? (Select all that apply)',
        options: ['More Robotics (more sensors and more programming: take on harder mazes and obstacle courses)',
          'Advanced Mechatronics (soldering, servos and stepper motors: build an Egg Bot and a Draw Bot)',
          'Creative Electronics (Bug Bots, LED candles, and paper circuits from scratch; soldering for older kids)',
          'Basic Engineering (trusses, linkages, catapults, and mechanisms from everyday materials)',
          'Things That Fly! (rockets, motorized airplanes, mini-drones, and parachutes)',
          '3D Design & Printing (design in TinkerCAD, print it, and take it home)',
          'Coding & Microcontrollers (Scratch, Python, Arduino, Raspberry Pi)',
          'Intro to AI (using AI safely, for art, music, and writing code)',
          'CSI & Cybersleuths (fingerprints, ink chromatography, secret ciphers, and digital clues)',
          'Other:'],
        // Answers given before the options were renamed (2026-12-10) count under the new name.
        renamed: {
          'Intro to Robotics (program a robot with sensors to run mazes and obstacle courses)': 'More Robotics (more sensors and more programming: take on harder mazes and obstacle courses)',
          'Robotics & Autonomous Challenges (sensors, obstacle courses, friendly competitions)': 'More Robotics (more sensors and more programming: take on harder mazes and obstacle courses)',
          '3D Design & 3D Printing Lab (design, prototype, and take home custom prints)': '3D Design & Printing (design in TinkerCAD, print it, and take it home)',
          'Engineering & Physics Builders (catapults, trebuchets, rockets, structural builds)': 'Basic Engineering (trusses, linkages, catapults, and mechanisms from everyday materials)',
          'CSI / Forensic Science Mystery Lab': 'CSI & Cybersleuths (fingerprints, ink chromatography, secret ciphers, and digital clues)',
        } },
      // Art next to the mostly-STEM list: one easy pick, asked of everyone.
      { id: 'q17_mix', sub: true, type: 'one', label: 'Our camps lean toward science, tech, and engineering. What mix would your child enjoy most?',
        options: ['Mostly STEM: building, coding, and robots', 'A blend: STEM with art and design mixed in (STEAM)',
          'More art: drawing, crafts, digital art, and design'] },
    ],
  },
];

// The early-bird sign-up (no number: it is not one of the survey's questions) is drawn separately: it is stored in its own table, never joined to the answers.
export const CONTACT_LABEL = 'Want early-bird access when Summer 2027 camp registration opens in late January?';
export const CONTACT_NOTE = 'Optional. Your name and email are saved separately from your answers above, so your survey stays anonymous.';

// Number the questions (follow-ups get none) and the sections in the order they appear.
let qn = 0;
SECTIONS.forEach((s, i) => {
  s.title = `Section ${i + 1}: ${s.title}`;
  for (const q of s.items) if (!q.sub) q.n = ++qn;
});

export const ITEMS = SECTIONS.flatMap((s) => s.items);
