/**
 * Bloub shaping functions (the blob outline: radii around a circle, smoothed into a closed curve), jeremy-prt/bloub,
 * b4bb3c1b5f93c7b87a2e8d620f667c4093d97749
 * MIT License. Copyright (c) 2026 Jérémy Perret. Permission is hereby granted, free of charge, to any person obtaining
 * a copy of this software and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
 * the following conditions: The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 */
import type { AvatarShape } from "@/lib/agent/avatar";

import { roundHundredths } from "./round-hundredths";

type Point = { x: number; y: number };

const POINTS = 64;
const FULL_TURN = Math.PI * 2;
/** The first point of an outline is at the top. */
const QUARTER_BACK = -Math.PI / 2;
const RADIUS = 15;
/** How far the lobes stand out, as a share of the radius. */
const LOBE_HEIGHT = 0.12;
/** How strongly the curve follows the neighbours of each point. */
const TENSION = 1 / 6;
const CENTER: Point = { x: 0, y: 0 };

/** The number of lobes of each shape. */
const LOBES: Readonly<Record<AvatarShape, number>> = {
  round: 1,
  clover: 3,
  soft: 4,
  star: 5,
  cloud: 6,
  ripple: 7,
};

/** One point of the outline, turned so that the outline starts at the top. */
function outlinePoint(angle: number, lobes: number): Point {
  const radius = 1 + LOBE_HEIGHT * Math.cos(angle * lobes);
  const x = radius * Math.cos(angle);
  const y = radius * Math.sin(angle);
  const cos = Math.cos(QUARTER_BACK);
  const sin = Math.sin(QUARTER_BACK);
  return { x: (x * cos - y * sin) * RADIUS, y: (x * sin + y * cos) * RADIUS };
}

const pair = ({ x, y }: Point): string => `${roundHundredths(x)} ${roundHundredths(y)}`;

/** The point beside `point` that pulls the curve along the line through its two neighbours. */
const pullPoint = (point: Point, from: Point, to: Point): string =>
  pair({ x: point.x + (to.x - from.x) * TENSION, y: point.y + (to.y - from.y) * TENSION });

function closedCurve(points: Point[]): string {
  const at = (index: number): Point => points.at(index % points.length) ?? CENTER;
  const segments = points.map((start, index) => {
    const end = at(index + 1);
    const leaving = pullPoint(start, at(index - 1), end);
    const arriving = pullPoint(end, at(index + 2), start);
    return `C${leaving} ${arriving} ${pair(end)}`;
  });
  return `M${pair(at(0))}${segments.join("")}Z`;
}

/** The outline of a shape, as the path of an SVG picture. */
export function blobPath(shape: AvatarShape): string {
  const points = Array.from({ length: POINTS }, (_, index) =>
    outlinePoint((index / POINTS) * FULL_TURN, LOBES[shape]),
  );
  return closedCurve(points);
}
