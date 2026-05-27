import { describe, it, expect } from "vitest"
import { assignGroupId, commitGroup, editGroup, ungroupExercise, splitOnDragOut, joinGroupByPosition } from "../superset-ops"

type Ex = { uid: string; supersetGroup: number | null }

const ex = (uid: string, g: number | null = null): Ex => ({ uid, supersetGroup: g })
const mk = (uid: string, g: number | null = null) => ({ uid, supersetGroup: g })

describe("assignGroupId", () => {
  it("returns 1 for an empty workout", () => {
    expect(assignGroupId([])).toBe(1)
  })

  it("returns 1 when no exercises have a group", () => {
    expect(assignGroupId([ex("a"), ex("b")])).toBe(1)
  })

  it("returns the next integer after a contiguous range", () => {
    expect(assignGroupId([ex("a", 1), ex("b", 1), ex("c", 2)])).toBe(3)
  })

  it("reuses gaps in the assigned ids", () => {
    expect(assignGroupId([ex("a", 1), ex("b", 3)])).toBe(2)
  })

  it("ignores nulls", () => {
    expect(assignGroupId([ex("a", null), ex("b", 1), ex("c", null), ex("d", 2)])).toBe(3)
  })
})

describe("commitGroup", () => {
  it("assigns a new group id to seed + all selected members", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "a", ["b", "c"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "d")?.supersetGroup).toBe(null)
  })

  it("places members immediately after the seed in selection order", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "a", ["d", "b"])
    expect(result.map((e) => e.uid)).toEqual(["a", "d", "b", "c"])
  })

  it("keeps the seed's original index when seed is mid-list", () => {
    const exs = [mk("a"), mk("b"), mk("c"), mk("d")]
    const result = commitGroup(exs, "b", ["d"])
    expect(result.map((e) => e.uid)).toEqual(["a", "b", "d", "c"])
  })

  it("does not affect exercises outside the selection", () => {
    const exs = [mk("a"), mk("b", 5), mk("c"), mk("d")]
    const result = commitGroup(exs, "c", ["d"])
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(5)
  })

  it("uses assignGroupId to pick the new id (fills gaps)", () => {
    const exs = [mk("a", 1), mk("b"), mk("c", 3)]
    const result = commitGroup(exs, "b", ["a"])
    // Input array has groups {1, 3} → assignGroupId returns 2.
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(2)
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(2)
  })
})

describe("editGroup", () => {
  it("adds new members and removes departed members", () => {
    const exs = [mk("a", 1), mk("b", 1), mk("c"), mk("d")]
    const result = editGroup(exs, 1, ["a", "c"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "d")?.supersetGroup).toBe(null)
  })

  it("collapses the group entirely if newMembers.length < 2", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = editGroup(exs, 1, ["a"])
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("collapses the group when newMembers is empty", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = editGroup(exs, 1, [])
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("keeps existing members adjacent and appends new members at the group's tail", () => {
    const exs = [mk("a", 1), mk("b", 1), mk("c"), mk("d")]
    const result = editGroup(exs, 1, ["a", "b", "c"])
    expect(result.map((e) => e.uid)).toEqual(["a", "b", "c", "d"])
  })

  it("ejects a removed middle member out of the group block instead of leaving it sandwiched", () => {
    // a,b,c are a group of 3; remove the middle one (b).
    const exs = [mk("a", 1), mk("b", 1), mk("c", 1), mk("d")]
    const result = editGroup(exs, 1, ["a", "c"])
    // b must no longer sit between the two surviving members.
    expect(result.map((e) => e.uid)).toEqual(["a", "c", "b", "d"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
  })

  it("keeps surviving members contiguous when removing the first member", () => {
    const exs = [mk("a", 1), mk("b", 1), mk("c", 1), mk("d")]
    const result = editGroup(exs, 1, ["b", "c"])
    // a ejected (stays above); b,c remain contiguous.
    expect(result.map((e) => e.uid)).toEqual(["a", "b", "c", "d"])
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
  })
})

describe("ungroupExercise", () => {
  it("clears supersetGroup on the target card", () => {
    const exs = [mk("a", 1), mk("b", 1), mk("c", 1)]
    const result = ungroupExercise(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
  })

  it("dissolves the group if removal leaves only one member", () => {
    const exs = [mk("a", 1), mk("b", 1)]
    const result = ungroupExercise(exs, "a")
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })

  it("is a no-op if target wasn't in a group", () => {
    const exs = [mk("a"), mk("b", 1), mk("c", 1)]
    const result = ungroupExercise(exs, "a")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(1)
    expect(result.find((e) => e.uid === "c")?.supersetGroup).toBe(1)
  })
})

describe("splitOnDragOut", () => {
  it("clears the group when the card lands outside its group's contiguous range", () => {
    const exs = [mk("a", 1), mk("c"), mk("d"), mk("b", 1)]
    const result = splitOnDragOut(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(null)
    expect(result.find((e) => e.uid === "a")?.supersetGroup).toBe(null)
  })

  it("keeps the group when the card is still adjacent to other members", () => {
    const exs = [mk("a", 1), mk("c", 1), mk("b", 1)]
    const result = splitOnDragOut(exs, "b")
    expect(result.every((e) => e.supersetGroup === 1)).toBe(true)
  })

  it("is a no-op for a non-grouped card", () => {
    const exs = [mk("a"), mk("b"), mk("c")]
    const result = splitOnDragOut(exs, "b")
    expect(result.every((e) => e.supersetGroup === null)).toBe(true)
  })
})

describe("joinGroupByPosition", () => {
  it("joins the group when dropped between two members of the same group", () => {
    const exs = [mk("a", 2), mk("x"), mk("b", 2)]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(2)
  })

  it("does nothing when the card is between two non-group cards", () => {
    const exs = [mk("a"), mk("x"), mk("b")]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(null)
  })

  it("does nothing when the neighbors belong to different groups", () => {
    const exs = [mk("a", 1), mk("x"), mk("b", 2)]
    const result = joinGroupByPosition(exs, "x")
    expect(result.find((e) => e.uid === "x")?.supersetGroup).toBe(null)
  })

  it("when card is between members of group B and was in group A, transfers", () => {
    const exs = [mk("a", 1), mk("c", 2), mk("b", 1), mk("d", 2)]
    const result = joinGroupByPosition(exs, "b")
    expect(result.find((e) => e.uid === "b")?.supersetGroup).toBe(2)
  })
})
