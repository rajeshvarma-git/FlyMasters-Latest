import { QueryClient } from "@tanstack/react-query";

// Short-lived reads only. Never share a response across sign-ins.
const reads = new QueryClient({ defaultOptions: { queries: { retry:false, gcTime:30000, staleTime:1500 } } });
export function screenRead<T>(key:string, owner:string, load:()=>Promise<T>) {
  return reads.fetchQuery({queryKey:[key,owner],queryFn:load});
}
export function forgetScreen(key:string) {
  reads.removeQueries({queryKey:[key]});
}
