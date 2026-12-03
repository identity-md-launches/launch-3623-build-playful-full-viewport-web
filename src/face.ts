// The ASCII smiley, drawn as fixed-width rows. Both states share the same row count and width,
// so a wink swaps characters without moving anything around it.
export const FACE_OPEN = [
  `    .-"""""""-.    `,
  `  .'           '.  `,
  ` /   .-.   .-.   \\ `,
  `:   ( o ) ( o )   :`,
  `|    '-'   '-'    |`,
  `:                 :`,
  `|   \\         /   |`,
  ` \\   '._____.'   / `,
  `  '.           .'  `,
  `    '-._____.-'    `,
];

export const FACE_WINK = [
  `    .-"""""""-.    `,
  `  .'           '.  `,
  ` /   .-.         \\ `,
  `:   ( o ) '---'   :`,
  `|    '-'          |`,
  `:                 :`,
  `|   \\         /   |`,
  ` \\   '.__U__.'   / `,
  `  '.           .'  `,
  `    '-._____.-'    `,
];
