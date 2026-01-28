// src/data/cards.js

export const MAJOR_FILES = [
  "00-fool.jpg",
  "01-magician.jpg",
  "02-high-priestess.jpg",
  "03-empress.jpg",
  "04-emperor.jpg",
  "05-hierophant.jpg",
  "06-lovers.jpg",
  "07-chariot.jpg",
  "08-strength.jpg",
  "09-hermit.jpg",
  "10-wheel.jpg",
  "11-justice.jpg",
  "12-hanged-man.jpg",
  "13-death.jpg",
  "14-temperance.jpg",
  "15-devil.jpg",
  "16-tower.jpg",
  "17-star.jpg",
  "18-moon.jpg",
  "19-sun.jpg",
  "20-judgement.jpg",
  "21-world.jpg",
];

export const MINOR_FILES = [
  "01-ace.jpg",
  "02-two.jpg",
  "03-three.jpg",
  "04-four.jpg",
  "05-five.jpg",
  "06-six.jpg",
  "07-seven.jpg",
  "08-eight.jpg",
  "09-nine.jpg",
  "10-ten.jpg",
  "11-page.jpg",
  "12-knight.jpg",
  "13-queen.jpg",
  "14-king.jpg",
];

function humanize(name) {
  return name
    .replace(".jpg", "")
    .replace(/^\d+-/, "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

export function allCardImages() {
  const majors = MAJOR_FILES.map((file, index) => ({
    id: `major-${index}`,
    arcana: "major",
    suit: null,
    title: humanize(file),
    img: `/cards/major/${file}`,
  }));

  const suits = ["cups", "wands", "swords", "pentacles"];

  const minors = suits.flatMap((suit) =>
    MINOR_FILES.map((file, index) => ({
      id: `minor-${suit}-${index}`,
      arcana: "minor",
      suit,
      title: `${humanize(file)} of ${humanize(suit)}`,
      img: `/cards/minor/${suit}/${file}`,
    }))
  );

  return [...majors, ...minors];
}
