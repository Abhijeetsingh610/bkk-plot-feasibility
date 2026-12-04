declare module 'clipper-lib' {
  interface IntPoint { X: number; Y: number }
  type Path = IntPoint[]
  type Paths = Path[]
  class PolyNode {
    Contour(): Path
    Childs(): PolyNode[]
    IsHole(): boolean
  }
  class PolyTree extends PolyNode {}
  class Clipper {
    AddPath(path: Path, polyType: number, closed: boolean): boolean
    AddPaths(paths: Paths, polyType: number, closed: boolean): boolean
    Execute(clipType: number, solution: Paths | PolyTree, subjFill?: number, clipFill?: number): boolean
    static Area(path: Path): number
  }
  class ClipperOffset {
    constructor(miterLimit?: number, arcTolerance?: number)
    AddPath(path: Path, joinType: number, endType: number): void
    AddPaths(paths: Paths, joinType: number, endType: number): void
    Execute(solution: Paths | PolyTree, delta: number): void
  }
  const ClipperLib: {
    Clipper: typeof Clipper
    ClipperOffset: typeof ClipperOffset
    PolyTree: typeof PolyTree
    PolyType: { ptSubject: number; ptClip: number }
    ClipType: { ctIntersection: number; ctUnion: number; ctDifference: number; ctXor: number }
    PolyFillType: { pftEvenOdd: number; pftNonZero: number; pftPositive: number; pftNegative: number }
    JoinType: { jtSquare: number; jtRound: number; jtMiter: number }
    EndType: { etOpenSquare: number; etOpenRound: number; etOpenButt: number; etClosedLine: number; etClosedPolygon: number }
  }
  export default ClipperLib
}
