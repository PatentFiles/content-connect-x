/** Diagnostics explain failures without returning OCR text, file URLs, document
 * numbers, face embeddings, free-form model messages, or other private fields. */
const FIELDS=['legal_name','date_of_birth','expiry_date','document_number'];
const PHASES=['scan_0','scan_1','scan_2','scan_3','scan_4','scan_5'];
// Only allowlisted booleans. No OCR, embeddings or photographs in diagnostics.
const list=(value,allowed,max)=>Array.isArray(value)?[...new Set(value.filter(item=>allowed.includes(item)))].slice(0,max):[];
const boundedNumber=(value,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max?value:null;
export function sanitizedCheckDetails(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 return {
  worker_revision:typeof value.worker_revision==='string'&&/^[a-zA-Z0-9.-]{1,64}$/.test(value.worker_revision)?value.worker_revision:null,
  processing_ms:boundedNumber(value.processing_ms,180000),
  low_confidence_fields:list(value.low_confidence_fields,FIELDS,4),
  barcode_decoded:typeof value.barcode_decoded==='boolean'?value.barcode_decoded:null,
  front_back_mismatches:list(value.front_back_mismatches,FIELDS,4),
  // Permit only a validated calendar date and a boolean; never return raw barcode text.
  barcode_expiry:typeof value.barcode_expiry==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.barcode_expiry)?value.barcode_expiry:null,
  visual_expiry_conflict:value.visual_expiry_conflict===true,
  middle_initial_ocr_join_corrected:value.middle_initial_ocr_join_corrected===true,
  authenticity_available:typeof value.authenticity_available==='boolean'?value.authenticity_available:null,
  authenticity_score:boundedNumber(value.authenticity_score,1),
  authenticity_flag_count:Number.isInteger(value.authenticity_flag_count)?boundedNumber(value.authenticity_flag_count,100):null,
  frame_checks:Array.isArray(value.frame_checks)?value.frame_checks.filter(v=>v&&PHASES.includes(v.phase)).slice(0,6).map(v=>({phase:v.phase,face_present:v.face_present===true,confidence_passed:v.confidence_passed===true,identity_passed:v.identity_passed===true})):[],
  scan_checks:value.scan_checks&&typeof value.scan_checks==='object'&&!Array.isArray(value.scan_checks)?{six_frames:value.scan_checks.six_frames===true,all_faces_detected:value.scan_checks.all_faces_detected===true,same_face:value.scan_checks.same_face===true,passive_pad_verified:value.scan_checks.passive_pad_verified===true}:null,
 };
}
