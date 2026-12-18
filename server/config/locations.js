// Province / region -> cities used by the report form and validated by the API.
const locations = {
  'Punjab': ['Lahore', 'Rawalpindi', 'Faisalabad', 'Multan', 'Gujranwala', 'Sialkot', 'Sargodha', 'Bahawalpur', 'Gujrat', 'Sheikhupura', 'Kasur', 'Sahiwal', 'Okara', 'Jhelum', 'Dera Ghazi Khan', 'Rahim Yar Khan', 'Muridke', 'Chiniot', 'Khanewal', 'Hafizabad'],
  'Sindh': ['Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Mirpur Khas', 'Nawabshah', 'Thatta', 'Jacobabad', 'Shikarpur', 'Khairpur'],
  'Khyber Pakhtunkhwa': ['Peshawar', 'Mardan', 'Abbottabad', 'Mingora', 'Kohat', 'Bannu', 'Dera Ismail Khan', 'Mansehra', 'Swabi', 'Nowshera'],
  'Balochistan': ['Quetta', 'Gwadar', 'Turbat', 'Khuzdar', 'Sibi', 'Chaman', 'Zhob', 'Hub'],
  'Islamabad Capital Territory': ['Islamabad'],
  'Azad Jammu and Kashmir': ['Muzaffarabad', 'Mirpur', 'Rawalakot', 'Kotli', 'Bhimber'],
  'Gilgit-Baltistan': ['Gilgit', 'Skardu', 'Hunza', 'Ghizer', 'Diamer']
};

module.exports = locations;
