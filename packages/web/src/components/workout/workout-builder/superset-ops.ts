import type { WorkoutBuilderFormData } from "@/lib/validators"

type Exercise = WorkoutBuilderFormData["exercises"][number]
type Sparse = Pick<Exercise, "supersetGroup">

/**
 * Smallest positive integer not currently used as `supersetGroup` in the workout.
 * Survives ungrouping (reuses freed ids) and is deterministic.
 */
export function assignGroupId(exercises: ReadonlyArray<Sparse>): number {
  const used = new Set<number>()
  for (const e of exercises) {
    if (e.supersetGroup != null) used.add(e.supersetGroup)
  }
  let id = 1
  while (used.has(id)) id++
  return id
}

/**
 * Commit a new superset:
 *   1. Assigns the smallest unused group id (via assignGroupId on the input array).
 *   2. Seed stays in its current position.
 *   3. Other selected members are spliced in immediately after the seed,
 *      in `memberUids` (selection) order. Cards previously between seed
 *      and the moved members shift down.
 *   4. Returns a new array — input is not mutated.
 *
 * `memberUids` should NOT include the seed.
 */
export function commitGroup<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  seedUid: string,
  memberUids: ReadonlyArray<string>,
): E[] {
  const newId = assignGroupId(exercises)
  const seedIdx = exercises.findIndex((e) => e.uid === seedUid)
  if (seedIdx < 0) return [...exercises]

  // Pull out the members in selection order (skip dups, skip the seed itself).
  const membersInOrder: E[] = []
  const seen = new Set<string>([seedUid])
  for (const uid of memberUids) {
    if (seen.has(uid)) continue
    const ex = exercises.find((e) => e.uid === uid)
    if (ex) {
      membersInOrder.push(ex)
      seen.add(uid)
    }
  }

  // Build the new list: everything before the seed (excluding members), then
  // seed (stamped), then members in selection order, then everyone else.
  const beforeSeed = exercises.slice(0, seedIdx).filter((e) => !seen.has(e.uid))
  const after = exercises.slice(seedIdx + 1).filter((e) => !seen.has(e.uid))
  const seedEx = exercises[seedIdx]

  const stamp = (e: E): E => ({ ...e, supersetGroup: newId })
  return [
    ...beforeSeed,
    stamp(seedEx),
    ...membersInOrder.map(stamp),
    ...after,
  ]
}

/**
 * Apply a new member set to an existing group:
 *   - Members in newMemberUids that aren't currently in the group are added.
 *   - Existing members not in newMemberUids are removed (supersetGroup cleared).
 *   - If newMemberUids.length < 2, the entire group is dissolved.
 *   - Auto-arrange: surviving members keep their relative order; newly joining
 *     members are appended at the group's tail. The group is always re-collapsed
 *     into ONE contiguous block anchored at the first surviving member's spot, so
 *     a removed *middle* member is ejected out of the block (it lands wherever the
 *     non-member shift leaves it — directly below the block, or above if it was the
 *     leading member) rather than staying sandwiched between two members.
 */
export function editGroup<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  groupId: number,
  newMemberUids: ReadonlyArray<string>,
): E[] {
  if (newMemberUids.length < 2) {
    return exercises.map((e) =>
      e.supersetGroup === groupId ? { ...e, supersetGroup: null } : e,
    )
  }

  const newSet = new Set(newMemberUids)
  const currentMembers = exercises.filter((e) => e.supersetGroup === groupId)
  const currentSet = new Set(currentMembers.map((e) => e.uid))

  // Stamp membership: joiners gain the group id, departed members lose it.
  const stamped: E[] = exercises.map((e) => {
    if (newSet.has(e.uid)) return { ...e, supersetGroup: groupId }
    if (e.supersetGroup === groupId) return { ...e, supersetGroup: null }
    return e
  })

  // Desired member order: surviving members (relative order preserved), then
  // newly joining members in selection order.
  const survivors = currentMembers
    .filter((e) => newSet.has(e.uid))
    .map((e) => e.uid)
  const joiners = newMemberUids.filter((uid) => !currentSet.has(uid))
  const orderedMemberUids = [...survivors, ...joiners]
  if (orderedMemberUids.length === 0) return stamped

  // Collapse the members into one contiguous block, anchored at the first
  // ordered member's current position. Non-members keep their order and fill
  // around the block — so an ejected middle member shifts below the block.
  const memberUidSet = new Set(orderedMemberUids)
  const rest = stamped.filter((e) => !memberUidSet.has(e.uid))
  const memberExs = orderedMemberUids
    .map((uid) => stamped.find((e) => e.uid === uid))
    .filter((e): e is E => !!e)
  const firstMemberIdx = stamped.findIndex((e) => e.uid === orderedMemberUids[0])
  const insertAt = stamped
    .slice(0, firstMemberIdx)
    .filter((e) => !memberUidSet.has(e.uid)).length

  return [...rest.slice(0, insertAt), ...memberExs, ...rest.slice(insertAt)]
}

/**
 * Remove one card from its group. If the group then has fewer than 2 members,
 * dissolve the whole group (clear supersetGroup on the remaining lone member).
 */
export function ungroupExercise<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  uid: string,
): E[] {
  const target = exercises.find((e) => e.uid === uid)
  if (!target || target.supersetGroup == null) return [...exercises]
  const groupId = target.supersetGroup

  const cleared = exercises.map((e) =>
    e.uid === uid ? { ...e, supersetGroup: null } : e,
  )

  const remaining = cleared.filter((e) => e.supersetGroup === groupId)
  if (remaining.length >= 2) return cleared

  return cleared.map((e) =>
    e.supersetGroup === groupId ? { ...e, supersetGroup: null } : e,
  )
}

/**
 * Called after a drag-end when the dragged card was previously in a group.
 * If the card's new position is no longer adjacent to other members of its
 * old group (above OR below neighbor), remove it from the group (and dissolve
 * if only 1 member remains).
 */
export function splitOnDragOut<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  draggedUid: string,
): E[] {
  const draggedIdx = exercises.findIndex((e) => e.uid === draggedUid)
  if (draggedIdx < 0) return [...exercises]
  const dragged = exercises[draggedIdx]
  if (dragged.supersetGroup == null) return [...exercises]
  const groupId = dragged.supersetGroup

  const above = draggedIdx > 0 ? exercises[draggedIdx - 1] : null
  const below = draggedIdx < exercises.length - 1 ? exercises[draggedIdx + 1] : null
  const adjacentMember =
    (above && above.supersetGroup === groupId) ||
    (below && below.supersetGroup === groupId)

  if (adjacentMember) return [...exercises]

  return ungroupExercise(exercises, draggedUid)
}

/**
 * Called after a drag-end when the dragged card may be between two cards
 * belonging to the same group (other than the dragged card itself). If so,
 * the dragged card joins that group. If the dragged card was previously in
 * a different group whose remaining size falls below 2, that source group
 * is also dissolved.
 */
export function joinGroupByPosition<E extends Sparse & { uid: string }>(
  exercises: ReadonlyArray<E>,
  draggedUid: string,
): E[] {
  const idx = exercises.findIndex((e) => e.uid === draggedUid)
  if (idx <= 0 || idx >= exercises.length - 1) return [...exercises]
  const above = exercises[idx - 1]
  const below = exercises[idx + 1]
  if (
    above.supersetGroup != null &&
    above.supersetGroup === below.supersetGroup &&
    exercises[idx].supersetGroup !== above.supersetGroup
  ) {
    const targetGroup = above.supersetGroup
    const sourceGroup = exercises[idx].supersetGroup
    let result = exercises.map((e) =>
      e.uid === draggedUid ? { ...e, supersetGroup: targetGroup } : e,
    )
    if (sourceGroup != null) {
      const remaining = result.filter((e) => e.supersetGroup === sourceGroup)
      if (remaining.length < 2) {
        result = result.map((e) =>
          e.supersetGroup === sourceGroup ? { ...e, supersetGroup: null } : e,
        )
      }
    }
    return result
  }
  return [...exercises]
}
