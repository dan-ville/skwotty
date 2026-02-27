import { describe, it, expect } from "vitest"
import { detectFormat } from "../import/detector"

describe("detectFormat", () => {
  it("detects valid Skwotty JSON export", () => {
    const content = JSON.stringify({
      version: 1,
      user: { email: "test@example.com" },
      exercises: [],
    })
    expect(detectFormat("export.json", content)).toEqual({ type: "skwotty-json" })
  })

  it("returns unknown for JSON missing required fields", () => {
    const content = JSON.stringify({ foo: "bar" })
    const result = detectFormat("data.json", content)
    expect(result.type).toBe("unknown")
    if (result.type === "unknown") {
      expect(result.reason).toMatch(/does not match/)
    }
  })

  it("returns unknown for invalid JSON", () => {
    const result = detectFormat("bad.json", "not json {{{")
    expect(result.type).toBe("unknown")
    if (result.type === "unknown") {
      expect(result.reason).toMatch(/Invalid JSON/)
    }
  })

  it("detects Hevy CSV by exercise_title and set_index headers", () => {
    const content = "title,exercise_title,set_index,weight_lbs,reps\nPush,Bench Press,1,135,10"
    const result = detectFormat("hevy.csv", content)
    expect(result).toEqual({ type: "hevy-csv", delimiter: "," })
  })

  it("detects Strong CSV by Exercise Name and Set Order headers", () => {
    const content = "Date,Workout Name,Exercise Name,Set Order,Weight (lbs),Reps\n2024-01-01,Push,Bench,1,135,10"
    const result = detectFormat("strong.csv", content)
    expect(result).toEqual({ type: "strong-csv", delimiter: "," })
  })

  it("detects Skwotty CSV by Exercise Name, Set Number, and Weight Unit headers", () => {
    const content =
      "Date,Workout Name,Exercise Name,Set Number,Weight,Reps,Weight Unit\n2024-01-01,Push,Bench,1,135,10,lbs"
    const result = detectFormat("skwotty.csv", content)
    expect(result).toEqual({ type: "skwotty-csv", delimiter: "," })
  })

  it("detects TSV variant with tab delimiter", () => {
    const content =
      "title\texercise_title\tset_index\tweight_lbs\treps\nPush\tBench Press\t1\t135\t10"
    const result = detectFormat("hevy.tsv", content)
    expect(result).toEqual({ type: "hevy-csv", delimiter: "\t" })
  })

  it("returns unknown for unrecognized CSV headers", () => {
    const content = "foo,bar,baz\n1,2,3"
    const result = detectFormat("data.csv", content)
    expect(result.type).toBe("unknown")
    if (result.type === "unknown") {
      expect(result.reason).toMatch(/Unrecognized CSV/)
    }
  })

  it("returns unknown for CSV with only headers and no data", () => {
    const content = "Exercise Name,Set Order"
    const result = detectFormat("empty.csv", content)
    expect(result.type).toBe("unknown")
    if (result.type === "unknown") {
      expect(result.reason).toMatch(/no data rows/)
    }
  })

  it("returns unknown for unsupported file extensions", () => {
    const result = detectFormat("data.xlsx", "some content")
    expect(result.type).toBe("unknown")
    if (result.type === "unknown") {
      expect(result.reason).toMatch(/Unsupported file type/)
    }
  })
})
