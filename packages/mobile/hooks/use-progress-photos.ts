import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import {
  getPhotoIndex,
  saveProgressPhoto,
  deleteProgressPhoto,
} from "../lib/photo-storage"

export function useProgressPhotos() {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ["progress-photos"],
    queryFn: getPhotoIndex,
  })

  const addPhoto = useMutation({
    mutationFn: ({ uri, note }: { uri: string; note?: string }) =>
      saveProgressPhoto(uri, note),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["progress-photos"] }),
  })

  const removePhoto = useMutation({
    mutationFn: (id: string) => deleteProgressPhoto(id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["progress-photos"] }),
  })

  return {
    photos: query.data ?? [],
    isLoading: query.isLoading,
    addPhoto,
    removePhoto,
  }
}
