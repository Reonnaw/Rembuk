/** Eight groups of eight, so two hashes can be compared by eye. Copies as one string. */
export function Hash({ value }: { value: string }) {
  return (
    <code className="grid w-fit grid-cols-[repeat(2,auto)] gap-x-4 gap-y-1 font-mono text-sm sm:grid-cols-[repeat(4,auto)]">
      {value.match(/.{1,8}/g)?.map((group, index) => (
        <span key={index}>{group}</span>
      ))}
    </code>
  );
}
