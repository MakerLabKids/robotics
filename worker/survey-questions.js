// The survey, as data. The form page and the results page are both drawn from this list.
// Types: one (pick one), many (pick any), scale (1-5), short (one line), long (paragraph).
// An option written "Other:" gets a text box beside it.
// sub: true draws the item as a follow-up to the one above it.

export const TITLE = 'Maker Lab Kids: Fall Semester After-School Robotics Parent Survey';

export const INTRO =
  'Thank you for trusting Maker Lab Kids with your young engineer this semester! As we wrap up our ' +
  'inaugural after-school robotics session and plan for Spring and Summer 2027, we would love 3–4 ' +
  'minutes of your honest feedback. Your input directly shapes our upcoming schedules, locations, and projects.';

export const SECTIONS = [
  {
    title: 'Section 1: Schedule & Logistics',
    items: [
      { id: 'q1', n: 1, type: 'one', label: 'How well did the current day of the week work for your family’s after-school schedule?',
        options: ['Worked great', 'Worked okay, though another day would be slightly easier', 'Difficult — we had frequent conflicts'] },
      { id: 'q1_days', sub: true, type: 'many', label: 'Optional: Which day(s) of the week would you prefer for Spring semester?',
        options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
      { id: 'q2', n: 2, type: 'one', label: 'How did the class start time and session length feel for your child?',
        options: ['Just right', 'Too early (rushed transition after dismissal/pickup)', 'Too late (child was tired or hungry by the end)',
          'Session felt too short to finish builds', 'Session felt too long'] },
      { id: 'q3', n: 3, type: 'scale', label: 'How smooth were dismissal, check-in, and parent pickup procedures?',
        low: 'Needs improvement', high: 'Seamless' },
      { id: 'q3_comment', sub: true, type: 'long', label: 'Optional: Anything we can tighten up at drop-off or pick-up?' },
    ],
  },
  {
    title: 'Section 2: Learning Environment & Group Dynamics',
    items: [
      { id: 'q4', n: 4, type: 'scale', label: 'How did you feel about the physical classroom/makerspace environment (space to build, noise level, organization, and equipment)?',
        low: 'Needs improvement', high: 'Great setup' },
      { id: 'q5', n: 5, type: 'one', label: 'How well did the group size and instructor-to-student ratio support your child?',
        options: ['Ideal — my child got plenty of hands-on help and attention', 'Good overall, though slightly smaller groups would help',
          'Too crowded — my child had to wait too long for help or parts'] },
      { id: 'q6', n: 6, type: 'one', label: 'Did your child feel comfortable, included, and supported by the instructors and peers?',
        options: ['Yes, consistently', 'Most of the time', 'Sometimes / Had a few rough days', 'No'] },
    ],
  },
  {
    title: 'Section 3: Curriculum, Pacing & Engagement',
    items: [
      { id: 'q7', n: 7, type: 'one', label: 'How appropriate was the difficulty and pacing of the robotics projects for your child’s age and experience level?',
        options: ['Too easy — they needed more challenge', 'Just right — challenging without being frustrating', 'A bit too fast or advanced'] },
      { id: 'q7_grade', sub: true, type: 'short', label: 'Child’s grade level (optional)' },
      { id: 'q8', n: 8, type: 'long', label: 'Which projects, tools, or activities did your child talk about most at home?' },
      { id: 'q9', n: 9, type: 'scale', label: 'How satisfied were you with the communication and updates you received from Maker Lab Kids (weekly recaps, photos, build progress, reminders)?',
        low: 'Wanted much more info', high: 'Just the right amount' },
    ],
  },
  {
    title: 'Section 4: Overall Semester Takeaways',
    items: [
      { id: 'q10', n: 10, type: 'long', label: 'What worked really well this semester that we should definitely keep doing?' },
      { id: 'q11', n: 11, type: 'long', label: 'What didn’t work as well, or what is one thing you would change for next semester?' },
      { id: 'q12', n: 12, type: 'one', label: 'How likely are you to enroll your child in a Spring Maker Lab Kids program (or recommend us to another family)?',
        options: ['Very likely — sign us up!', 'Somewhat likely, depending on the day/time', 'Unsure / Probably not'] },
    ],
  },
  {
    title: 'Section 5: Summer 2027 Camp Planning',
    items: [
      { id: 'q13', n: 13, type: 'one', label: 'Are you interested in week-long Maker Lab Kids STEM & Robotics camps for Summer 2027?',
        options: ['Yes, definitely!', 'Possibly, depending on dates and locations', 'No, we already have summer plans'] },
      { id: 'q14', n: 14, type: 'many', label: 'Which camp schedule format works best for your family? (Select all that apply)',
        options: ['Morning half-day (e.g., 9:00 AM – 12:00 PM)', 'Afternoon half-day (e.g., 1:00 PM – 4:00 PM)',
          'Full-day camp (e.g., 9:00 AM – 3:00 PM or 4:00 PM)',
          'Optional before-care or after-care (8:00 AM drop-off / 5:00 PM pickup) would be helpful'] },
      { id: 'q15', n: 15, type: 'many', label: 'Which area(s) would be most convenient for camp drop-off and pickup? (Select all that apply)',
        options: ['Holly Springs', 'Woodstock', 'Canton', 'Towne Lake / Sixes Road area', 'Hickory Flat / East Cherokee', 'Other:'] },
      { id: 'q16', n: 16, type: 'many', label: 'Which summer months are you most likely to book camps? (Select all that apply)',
        options: ['Late May (right after school lets out)', 'June', 'July', 'Early August (before school starts)'] },
      { id: 'q17', n: 17, type: 'many', label: 'Which camp themes would your child be most excited about? (Select all that apply)',
        options: ['Robotics & Autonomous Challenges (sensors, obstacle courses, friendly competitions)',
          'Coding & Microcontrollers (Scratch, Python, Arduino, Raspberry Pi)',
          '3D Design & 3D Printing Lab (design, prototype, and take home custom prints)',
          'Engineering & Physics Builders (catapults, trebuchets, rockets, structural builds)',
          'CSI / Forensic Science Mystery Lab', 'Other:'] },
    ],
  },
];

// Question 18 is drawn separately: it is stored in its own table, never joined to the answers.
export const CONTACT_LABEL = 'Want early-bird access when Summer 2027 camp registration opens in late January?';
export const CONTACT_NOTE = 'Optional. Your name and email are saved separately from your answers above, so your survey stays anonymous.';

export const ITEMS = SECTIONS.flatMap((s) => s.items);
