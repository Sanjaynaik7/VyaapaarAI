let ioInstance = null;

export function initSocketIO(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    socket.on('join_business', (businessId) => {
      if (businessId && typeof businessId === 'string') {
        socket.join(`business:${businessId}`);
      }
    });

    socket.on('leave_business', (businessId) => {
      if (businessId && typeof businessId === 'string') {
        socket.leave(`business:${businessId}`);
      }
    });

    socket.on('join_tracking', (token) => {
      if (token && typeof token === 'string') {
        socket.join(`tracking:${token}`);
      }
    });

    socket.on('join_enquiry', (enquiryId) => {
      if (enquiryId && typeof enquiryId === 'string') {
        socket.join(`enquiry:${enquiryId}`);
      }
    });
  });

  return ioInstance;
}

export function emitBusinessEvent(businessId, event, payload) {
  if (!ioInstance || !businessId) return;
  ioInstance.to(`business:${businessId}`).emit(event, payload);
}

export function emitEnquiryEvent(enquiryId, event, payload) {
  if (!ioInstance || !enquiryId) return;
  ioInstance.to(`enquiry:${String(enquiryId)}`).emit(event, payload);
}

export function emitTrackingEvent(token, event, payload) {
  if (!ioInstance || !token) return;
  ioInstance.to(`tracking:${token}`).emit(event, payload);
}
