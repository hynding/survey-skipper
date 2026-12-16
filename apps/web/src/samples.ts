import type { SurveyDefinitionInput } from 'survey-skipper';

/** Surveys the demo starts with. Each shows off a different kind of branching. */
export const SAMPLE_SURVEYS: SurveyDefinitionInput[] = [
  {
    id: 'coffee',
    version: 1,
    title: 'Coffee break',
    description: 'Branches on your first answer: coffee drinkers and tea drinkers see different questions.',
    cover: { illustration: 'coffee' },
    questions: [
      {
        id: 'drinks_coffee',
        text: 'Do you drink coffee?',
        type: 'boolean',
        required: true,
        rules: [{ if: { '==': [{ var: 'answer' }, false] }, goTo: 'tea' }],
      },
      {
        id: 'cups',
        text: 'How many cups on a typical day?',
        type: 'number',
        required: true,
        validation: { min: 1, max: 20 },
      },
      {
        id: 'styles',
        text: 'Which of these do you enjoy?',
        type: 'multi',
        required: true,
        answers: [
          { value: 'espresso', text: 'Espresso' },
          { value: 'latte', text: 'Latte' },
          { value: 'filter', text: 'Filter' },
          { value: 'cold_brew', text: 'Cold brew' },
        ],
      },
      {
        id: 'favorite',
        text: 'Of those, which is your favorite?',
        type: 'single',
        answersFrom: { question: 'styles' },
        rules: [{ end: 'coffee' }],
      },
      {
        id: 'tea',
        text: 'No coffee! Do you drink tea instead?',
        type: 'single',
        required: true,
        answers: [
          { value: 'green', text: 'Green tea' },
          { value: 'black', text: 'Black tea' },
          { value: 'none', text: 'Neither' },
        ],
        rules: [{ if: { '==': [{ var: 'answer' }, 'none'] }, end: 'neither' }],
      },
      {
        id: 'tea_time',
        text: 'When do you usually have your {{answers.tea}} tea?',
        type: 'single',
        answers: [
          { value: 'morning', text: 'Morning' },
          { value: 'afternoon', text: 'Afternoon' },
          { value: 'evening', text: 'Evening' },
        ],
      },
    ],
  },
  {
    id: 'feedback',
    version: 1,
    title: 'Product feedback',
    description: 'A 0 to 10 score decides the follow-up: unhappy, neutral and happy customers get different questions.',
    cover: { illustration: 'stars' },
    questions: [
      {
        id: 'nps',
        text: 'How likely are you to recommend us to a friend?',
        type: 'rating',
        required: true,
        validation: { min: 0, max: 10 },
        rules: [
          { if: { '<=': [{ var: 'answer' }, 6] }, goTo: 'improve' },
          { if: { '>=': [{ var: 'answer' }, 9] }, goTo: 'love' },
        ],
      },
      {
        id: 'missing',
        text: 'What would make it a 9 or 10 for you?',
        type: 'text',
        rules: [{ end: 'passive' }],
      },
      {
        id: 'improve',
        text: 'Sorry to hear that. What should we fix first?',
        type: 'single',
        required: true,
        answers: [
          { value: 'speed', text: 'Speed' },
          { value: 'price', text: 'Price' },
          { value: 'support', text: 'Support' },
          { value: 'other', text: 'Something else', isCustom: true },
        ],
      },
      {
        id: 'contact',
        text: 'May we contact you about it?',
        type: 'boolean',
        rules: [{ end: 'detractor' }],
      },
      {
        id: 'love',
        text: 'Thank you! What do you like most?',
        type: 'text',
      },
      {
        id: 'review',
        text: 'Would you leave us a public review?',
        type: 'boolean',
      },
    ],
  },
  {
    id: 'quiz',
    version: 1,
    title: 'Space quiz',
    description: 'Answers carry points, and the last question reads your score.',
    cover: { illustration: 'rocket' },
    questions: [
      {
        id: 'planets',
        text: 'How many planets are in the solar system?',
        type: 'single',
        required: true,
        answers: [
          { value: '8', text: 'Eight', score: 1 },
          { value: '9', text: 'Nine', score: 0 },
          { value: '12', text: 'Twelve', score: 0 },
        ],
      },
      {
        id: 'red',
        text: 'Which planet is called the Red Planet?',
        type: 'single',
        required: true,
        answers: [
          { value: 'venus', text: 'Venus', score: 0 },
          { value: 'mars', text: 'Mars', score: 1 },
          { value: 'jupiter', text: 'Jupiter', score: 0 },
        ],
      },
      {
        id: 'moon',
        text: 'Roughly how long does light take to reach us from the Moon?',
        type: 'single',
        required: true,
        answers: [
          { value: '1s', text: 'About a second', score: 1 },
          { value: '8m', text: 'About eight minutes', score: 0 },
          { value: '1d', text: 'About a day', score: 0 },
        ],
        rules: [{ if: { '<': [{ var: 'score' }, 3] }, goTo: 'retry' }],
      },
      {
        id: 'perfect',
        text: 'A perfect {{score}} out of 3! Which space topic should the next quiz cover?',
        type: 'text',
        rules: [{ end: 'perfect' }],
      },
      {
        id: 'retry',
        text: 'You scored {{score}} out of 3. Would you like to try a harder quiz next time?',
        type: 'boolean',
      },
    ],
  },
  {
    id: 'lighthouse',
    version: 1,
    title: 'The lighthouse keeper',
    description: 'A choose-your-own-adventure story: each choice leads to a different scene, with a picture for every scene and ending.',
    cover: { illustration: 'lighthouse' },
    mode: 'story',
    questions: [
      {
        id: 'dusk',
        text: 'Night falls on Gull Rock. You are the keeper of the lighthouse, and the lamp is your job: keep it burning until dawn.',
        media: { src: 'stories/lighthouse/night.svg', alt: 'Gull Rock lighthouse at dusk, its lamp glowing over a calm sea' },
      },
      {
        id: 'storm',
        text: 'Near midnight a storm slams into the rock. The lamp sputters and goes dark, and through the rain you see the lights of a ship heading for the reef.',
        type: 'single',
        media: { src: 'stories/lighthouse/storm.svg', alt: 'A storm over the dark lighthouse, with a ship out at sea' },
        answers: [
          { value: 'climb', text: 'Climb the tower and relight the lamp', goTo: 'lamp_room', media: { src: 'stories/lighthouse/lamp-room.svg', alt: '' } },
          { value: 'row', text: 'Row out and warn the ship', goTo: 'dinghy', media: { src: 'stories/lighthouse/dinghy.svg', alt: '' } },
        ],
      },
      {
        id: 'lamp_room',
        text: 'At the top of the tower the wick is soaked. You have a can of oil and one dry box of matches.',
        type: 'single',
        media: { src: 'stories/lighthouse/lamp-room.svg', alt: 'The lamp room: a great glass lens, rain on the windows, oil and matches' },
        answers: [
          { value: 'light', text: 'Refill the oil and strike a match', end: 'beacon' },
          { value: 'lantern', text: 'Take a hand lantern out to the gallery', goTo: 'gallery' },
        ],
      },
      {
        id: 'gallery',
        text: 'Out on the gallery the wind nearly takes your lantern. The ship flashes back: it has seen you, but it cannot see the reef.',
        type: 'single',
        answers: [
          { value: 'guide', text: 'Swing the lantern toward the safe channel', end: 'beacon' },
          { value: 'back', text: 'Run back inside and try the lamp again', goTo: 'lamp_room' },
        ],
      },
      {
        id: 'dinghy',
        text: 'The dinghy climbs wave after wave. Halfway to the ship, you spot a sailor in the water, waving.',
        type: 'single',
        media: { src: 'stories/lighthouse/dinghy.svg', alt: 'A small rowing boat climbs a wave towards the ship' },
        answers: [
          { value: 'save', text: 'Pull the sailor aboard and head for the harbour', end: 'rescue' },
          { value: 'press', text: 'Keep rowing for the ship', end: 'adrift' },
        ],
      },
    ],
    endings: {
      beacon: {
        title: 'The light returns',
        text: 'The beam sweeps the sea again. The ship turns in time and slips past the reef. In the morning its captain sends a crate of oranges up the rock steps.',
        media: { src: 'stories/lighthouse/beacon.svg', alt: 'The lighthouse beam sweeps the sea and the ship passes safely' },
      },
      rescue: {
        title: 'Hero of the harbour',
        text: 'You row the sailor home at dawn. The ship found its own way past the reef, and the whole harbour knows your name by breakfast.',
        media: { src: 'stories/lighthouse/rescue.svg', alt: 'Dawn in the harbour: the keeper rows home with a rescued sailor waving' },
      },
      adrift: {
        title: 'Lost in the fog',
        text: 'The storm passes, but a thick fog rolls in. You tie up to a bell buoy and wait for morning. The ship got through, though nobody will ever know you tried.',
        media: { src: 'stories/lighthouse/adrift.svg', alt: 'Fog all around: the little boat is tied to a bell buoy' },
      },
    },
  },
  {
    id: 'flight',
    version: 1,
    title: 'How was your flight?',
    description: 'Table questions: a 1 to 5 grid with a "No answer" column, a shared agreement scale, and a follow-up only for the parts rated low.',
    cover: { illustration: 'balloon' },
    scales: {
      agree: { preset: 'agree-5' },
    },
    questions: [
      {
        id: 'rate',
        text: 'Please rate the following aspects of your flight.',
        type: 'matrix',
        required: true,
        scale: { preset: 'numeric', from: 1, to: 5, startLabel: 'Very bad', endLabel: 'Very good' },
        optOut: 'No answer',
        rows: [
          { value: 'booking', text: 'Booking' },
          { value: 'seat', text: 'Seat comfort' },
          { value: 'staff', text: 'Personnel' },
          { value: 'food', text: 'Food' },
          { value: 'arrival', text: 'Arrival' },
        ],
      },
      {
        id: 'statements',
        text: 'How much do you agree?',
        type: 'matrix',
        scale: 'agree',
        randomizeRows: true,
        validation: { minRows: 2 },
        rows: [
          { value: 'again', text: 'I would fly with this airline again' },
          { value: 'value', text: 'The ticket was good value' },
          { value: 'on_time', text: 'We left and arrived on time' },
        ],
      },
      {
        id: 'why',
        text: 'Sorry to hear that. What went wrong?',
        showIf: { some: [[{ var: 'answers.rate.booking' }, { var: 'answers.rate.seat' }, { var: 'answers.rate.staff' }, { var: 'answers.rate.food' }, { var: 'answers.rate.arrival' }], { in: [{ var: '' }, [1, 2]] }] },
        type: 'text',
      },
      {
        id: 'thanks',
        text: 'Anything else you would like to tell us?',
        type: 'text',
      },
    ],
  },
];
