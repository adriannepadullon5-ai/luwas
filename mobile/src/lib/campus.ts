// Campus defaults for the mobile app (mirror of server/campus.json).
export const CAMPUS_NAME = 'Luwas';
export const CAMPUS_CENTER = { lat: 10.297, lng: 123.895 };
export const CAMPUS_RADIUS_METERS = 1000;

export interface CampusLandmark {
  name: string;
  lat: number;
  lng: number;
}

export const CAMPUS_LANDMARKS: CampusLandmark[] = [
  { name: 'Campus Main Gate', lat: 10.2974, lng: 123.8937 },
  { name: 'Main Library', lat: 10.2968, lng: 123.8946 },
  { name: 'Administration Building', lat: 10.2983, lng: 123.8929 },
  { name: 'Nursing Building', lat: 10.2989, lng: 123.8925 },
  { name: 'Engineering Building', lat: 10.2977, lng: 123.8962 },
  { name: 'IT Building', lat: 10.2961, lng: 123.8931 },
  { name: 'Gymnasium', lat: 10.2996, lng: 123.8912 },
  { name: 'Student Center', lat: 10.2971, lng: 123.8954 },
  { name: 'Cafeteria', lat: 10.2986, lng: 123.8948 },
  { name: 'University Chapel', lat: 10.2958, lng: 123.8922 },
  { name: 'Sports Field', lat: 10.3002, lng: 123.8931 },
  { name: 'Parking Lot A', lat: 10.2964, lng: 123.892 },
];
