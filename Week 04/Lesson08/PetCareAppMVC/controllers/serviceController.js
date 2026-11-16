const petModel = require('../models/petModel');
const serviceModel = require('../models/serviceModel');
const serviceBookingModel = require('../models/serviceBookingModel');

function toLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString) {
  if (typeof dateString !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return null;
  }

  const [year, month, day] = dateString.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return parsed;
}

function isPositiveInteger(value) {
  return Number.isInteger(Number(value)) && Number(value) > 0;
}

function listServices(req, res) {
  const userId = req.session.user.id;
  const selectedPetQuery = req.query.petId;

  petModel.getPetsByOwner(userId, (petError, pets) => {
    if (petError) {
      console.error('Error loading pets for services:', petError);
      return res.status(500).send('Unable to load pets.');
    }

    serviceModel.getActiveServices((serviceError, services) => {
      if (serviceError) {
        console.error('Error loading services:', serviceError);
        return res.status(500).send('Unable to load services.');
      }

      const validSelectedPet = pets.some((pet) => String(pet.id) === String(selectedPetQuery));
      const selectedPetId = validSelectedPet ? String(selectedPetQuery) : '';
      const today = toLocalDateString(new Date());

      res.render('services', {
        pets: pets || [],
        services: services || [],
        selectedPetId,
        today,
        messages: req.flash('success'),
        errors: req.flash('error'),
        session: req.session
      });
    });
  });
}

function createBooking(req, res) {
  const userId = req.session.user.id;
  const { petId, serviceId, bookingDate } = req.body;

  const validPetId = isPositiveInteger(petId);
  const validServiceId = isPositiveInteger(serviceId);
  const parsedDate = parseLocalDate(bookingDate);
  const today = parseLocalDate(toLocalDateString(new Date()));

  if (!validPetId || !validServiceId || !parsedDate || parsedDate < today) {
    req.flash('error', 'Choose a pet, service, and valid booking date.');
    return res.redirect('/services');
  }

  serviceBookingModel.createPendingBooking(
    userId,
    Number(petId),
    Number(serviceId),
    bookingDate,
    (dbError, result) => {
      if (dbError) {
        console.error('Error creating booking:', dbError);
        req.flash('error', 'Unable to create the booking. Please try again.');
        return res.redirect(`/services?petId=${encodeURIComponent(petId)}`);
      }

      if (!result) {
        req.flash('error', 'That pet or service is unavailable for booking.');
        return res.redirect('/services');
      }

      req.flash('success', 'Booking created. Payment is pending; no payment has been processed.');
      return res.redirect('/bookings');
    }
  );
}

function listBookings(req, res) {
  const userId = req.session.user.id;

  serviceBookingModel.getBookingsByOwner(userId, (dbError, bookings) => {
    if (dbError) {
      console.error('Error loading booking history:', dbError);
      return res.status(500).send('Unable to load booking history.');
    }

    res.render('bookings', {
      bookings: bookings || [],
      messages: req.flash('success'),
      errors: req.flash('error'),
      session: req.session
    });
  });
}

module.exports = {
  listServices,
  createBooking,
  listBookings
};
