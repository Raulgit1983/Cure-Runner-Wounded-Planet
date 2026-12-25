import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';

export interface BuilderVertex {
  position: Vector3;
  normal: Vector3;
  /** Direction the ink hull grows in. Defaults to the normal. */
  hull?: Vector3;
  colour: Color;
  mark: readonly [number, number];
  /** Indices into the shared light array; -1 for none. */
  light?: readonly [number, number];
  along?: number;
  sway?: number;
}

/** Merges many hand-placed pieces into one draw call. */
export class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly hulls: number[] = [];
  private readonly colours: number[] = [];
  private readonly marks: number[] = [];
  private readonly lights: number[] = [];
  private readonly alongs: number[] = [];
  private readonly sways: number[] = [];
  private readonly indices: number[] = [];

  get count() {
    return this.positions.length / 3;
  }

  vertex(vertex: BuilderVertex) {
    const hull = vertex.hull ?? vertex.normal;
    const light = vertex.light ?? [-1, -1];
    this.positions.push(vertex.position.x, vertex.position.y, vertex.position.z);
    this.normals.push(vertex.normal.x, vertex.normal.y, vertex.normal.z);
    this.hulls.push(hull.x, hull.y, hull.z);
    this.colours.push(vertex.colour.r, vertex.colour.g, vertex.colour.b);
    this.marks.push(vertex.mark[0], vertex.mark[1]);
    this.lights.push(light[0], light[1]);
    this.alongs.push(vertex.along ?? 0);
    this.sways.push(vertex.sway ?? 0);
    return this.count - 1;
  }

  triangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  /** Connects a rows x columns grid of vertices starting at `first`. */
  grid(first: number, rows: number, columns: number, flip = false) {
    for (let row = 0; row < rows - 1; row += 1) {
      for (let column = 0; column < columns - 1; column += 1) {
        const a = first + row * columns + column;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        if (flip) this.indices.push(a, b, c, b, d, c);
        else this.indices.push(a, c, b, b, c, d);
      }
    }
  }

  build() {
    const geometry = new BufferGeometry();
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    set('position', this.positions, 3);
    set('normal', this.normals, 3);
    set('aHull', this.hulls, 3);
    set('color', this.colours, 3);
    set('aMark', this.marks, 2);
    set('aLight', this.lights, 2);
    set('aAlong', this.alongs, 1);
    set('aSway', this.sways, 1);
    geometry.setIndex(this.indices);
    return geometry;
  }
}
