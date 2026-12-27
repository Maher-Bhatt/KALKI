import Image from "next/image";

export function PlatformMark({ id, size = 20 }: { id: "windows" | "store" | "macos" | "linux"; size?: number }) {
  return <Image src={"/platforms/" + id + ".svg"} alt="" width={size} height={size}
    className={"platform-mark mark-" + id} unoptimized aria-hidden="true" />;
}
