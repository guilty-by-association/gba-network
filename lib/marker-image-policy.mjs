// Only inspect pixels and recognized image text, not the marker's descriptive label.
const privateImageText=/\b\d{3}-\d{2}-\d{4}\b|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{1,6}\s+[\w. -]{2,55}\s(?:street|st\.?|avenue|ave\.?|road|rd\.?|drive|dr\.?|lane|ln\.?|court|ct\.?|boulevard|blvd\.?|way|place|pl\.?|terrace|circle|highway|parkway)\b|\b(?:social security|driver'?s? licen[cs]e|date of birth|passport|home address|private address|account number|license plate number|full name)\b/i;
export function markerImageDecision(faceCount,recognizedText){
 if(!Number.isInteger(faceCount)||faceCount<0||typeof recognizedText!=='string')return 'unavailable';
 return faceCount>0||privateImageText.test(recognizedText)?'withheld':'approved';
}
