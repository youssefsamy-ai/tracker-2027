/** Written for this app. The user's own lines and favourites are stored as records. */
export const AFFIRMATIONS = [
  "Small steps, taken daily, change a year.",
  "I can do difficult things one hour at a time.",
  "I begin again as often as I need to.",
  "My effort today is a gift to who I am becoming.",
  "I choose depth over hurry.",
  "I am patient with my progress and serious about my work.",
  "What I practise quietly becomes who I am.",
  "I ask questions, and that is how I grow.",
  "I give my attention to what matters most.",
  "Rest is part of the work.",
  "I am grateful for today and careful with my time.",
  "I would rather be consistent than perfect.",
  "One honest page, one honest hour, one honest effort.",
  "I trust what I have prepared, and I keep preparing.",
];

/** The same line all day, and a different one tomorrow. */
export const affirmationFor = (list: string[], dayNumber: number) =>
  list[((dayNumber % list.length) + list.length) % list.length]!;
