// Dark tactical / night-vision Google Maps style array.
export const DARK_TACTICAL_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#0D1117" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#4d5a52" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0D1117" }] },
  {
    featureType: "administrative",
    elementType: "geometry",
    stylers: [{ color: "#1f4d33" }],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#6fae8a" }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#3f5a4a" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#0f2318" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#161B22" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#0a3d22" }],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#5a7d68" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: "#21262D" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#00401A" }],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [{ color: "#161B22" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#05130c" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#2f5a44" }],
  },
];
