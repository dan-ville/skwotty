import { describe, it, expect } from "vitest"
import { parseCSV, generateCSV } from "../csv"

describe("parseCSV", () => {
  it("parses simple CSV rows", () => {
    const result = parseCSV("a,b,c\n1,2,3")
    expect(result).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ])
  })

  it("parses TSV with tab delimiter", () => {
    const result = parseCSV("a\tb\tc\n1\t2\t3", "\t")
    expect(result).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ])
  })

  it("handles quoted fields with commas", () => {
    const result = parseCSV('a,"b,c",d\n1,"2,3",4')
    expect(result).toEqual([
      ["a", "b,c", "d"],
      ["1", "2,3", "4"],
    ])
  })

  it("handles quoted fields with newlines", () => {
    const result = parseCSV('a,"b\nc",d')
    expect(result).toEqual([["a", "b\nc", "d"]])
  })

  it("handles escaped quotes inside quoted fields", () => {
    const result = parseCSV('a,"he said ""hello""",c')
    expect(result).toEqual([["a", 'he said "hello"', "c"]])
  })

  it("returns empty array for empty input", () => {
    expect(parseCSV("")).toEqual([])
  })

  it("handles single row without trailing newline", () => {
    const result = parseCSV("a,b,c")
    expect(result).toEqual([["a", "b", "c"]])
  })

  it("strips carriage returns", () => {
    const result = parseCSV("a,b\r\n1,2\r\n")
    expect(result).toEqual([
      ["a", "b"],
      ["1", "2"],
    ])
  })

  it("skips blank lines", () => {
    const result = parseCSV("a,b\n\n1,2")
    expect(result).toEqual([
      ["a", "b"],
      ["1", "2"],
    ])
  })
})

describe("generateCSV", () => {
  it("generates CSV from headers and rows", () => {
    const csv = generateCSV(["a", "b"], [["1", "2"], ["3", "4"]])
    expect(csv).toBe("a,b\n1,2\n3,4")
  })

  it("escapes fields containing the delimiter", () => {
    const csv = generateCSV(["name"], [["a,b"]])
    expect(csv).toBe('name\n"a,b"')
  })

  it("escapes fields containing quotes", () => {
    const csv = generateCSV(["name"], [['say "hi"']])
    expect(csv).toBe('name\n"say ""hi"""')
  })

  it("escapes fields containing newlines", () => {
    const csv = generateCSV(["name"], [["line1\nline2"]])
    expect(csv).toBe('name\n"line1\nline2"')
  })

  it("converts null/undefined to empty string", () => {
    const csv = generateCSV(["a", "b"], [[null, undefined]])
    expect(csv).toBe("a,b\n,")
  })

  it("supports TSV delimiter", () => {
    const csv = generateCSV(["a", "b"], [["1", "2"]], "\t")
    expect(csv).toBe("a\tb\n1\t2")
  })
})

describe("round-trip", () => {
  it("generateCSV then parseCSV preserves data", () => {
    const headers = ["name", "value", "note"]
    const rows = [["Bench Press", "135", "felt good"], ["Squat", "225", "hard"]]
    const csv = generateCSV(headers, rows)
    const parsed = parseCSV(csv)
    expect(parsed).toEqual([headers, ...rows])
  })

  it("round-trips fields with special characters", () => {
    const headers = ["name"]
    const rows = [['he said "hi, there"']]
    const csv = generateCSV(headers, rows)
    const parsed = parseCSV(csv)
    expect(parsed[1][0]).toBe('he said "hi, there"')
  })
})
