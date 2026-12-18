import { useViewer } from "@notionhq/custom-blocks/react"
import { listUsers } from "@notionhq/custom-blocks/users"
import { useEffect, useState } from "react"

// Fetch more workspace members only when the user asks for them.
export function useDirectory() {
  const viewer = useViewer()
  const user =
    viewer.status === "success" && viewer.type === "user"
      ? viewer.user
      : undefined
  const [viewerId, setViewerId] = useState<string>()
  useEffect(() => {
    let active = true
    setViewerId(undefined)
    void user?.getId().then((result) => {
      if (active && result.status === "success") setViewerId(result.id)
    })
    return () => {
      active = false
    }
  }, [user])
  const [loading, setLoading] = useState(true)
  const [people, setPeople] = useState(new Map<string, string>())
  const [cursor, setCursor] = useState<string>()
  const [next, setNext] = useState<string | null>(null)
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    setLoading(true)
    setNext(null)
    void listUsers({ startCursor: cursor }).then((result) => {
      if (!active) return
      setLoading(false)
      if (result.status === "error") {
        setError(result.error.message)
        return
      }
      setPeople((previous) => {
        const updated = new Map(previous)
        for (const { data } of result.users)
          updated.set(data.id, data.name || data.id)
        return updated
      })
      if (result.hasMore) setNext(result.nextCursor)
    })
    return () => {
      active = false
    }
  }, [cursor])
  return {
    loading,
    initialLoading: loading && !cursor,
    people,
    viewerId,
    error,
    more: next ? () => setCursor(next) : undefined,
  }
}
