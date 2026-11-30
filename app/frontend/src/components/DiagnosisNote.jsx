// The caveat shown next to every model output, in both modes.
export default function DiagnosisNote() {
  return (
    <p role='note' className='rounded-xl bg-[#FBE3F0] px-4 py-3 text-sm text-[#191C1E]'>
      <span className='font-semibold'>Experimental output, not a diagnosis.</span> This is a research test bench and
      must not be used for patient care.
    </p>
  )
}
